import multer from 'multer'
import {
  listMaterials,
  getMaterial,
  uploadMaterial,
  uploadAudioMaterial,
  renameMaterial,
  deleteMaterial,
  getMaterialDownloadUrl,
  findYoutubeMaterialByUrl,
  createYoutubeMaterial,
} from '../services/materials/materials-service.js'
import { extractVideoId, acquireYoutubeSource } from '../services/materials/youtube-source-service.js'
import { processDocument } from '../services/documents/document-processing-service.js'
import {
  isAllowedMaterialType,
  isValidMaterialSize,
  isAllowedAudioType,
  isValidAudioSize,
  isValidFilename,
  ALLOWED_MATERIAL_MIME_TYPES,
  ALLOWED_AUDIO_MIME_TYPES,
  MAX_MATERIAL_SIZE_BYTES,
  MAX_AUDIO_SIZE_BYTES,
} from '../utils/validators.js'

// Memory storage — the file buffer is handed straight to the Storage
// Service, never written to local disk.
export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MATERIAL_SIZE_BYTES },
}).single('file')

// Sprint 8-19: Audio + Transcription. Separate multer instance with its
// own (larger) size limit — MAX_AUDIO_SIZE_BYTES, not
// MAX_MATERIAL_SIZE_BYTES — since audio files are legitimately bigger
// than the document types the general upload path was sized for.
export const uploadAudioMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_SIZE_BYTES },
}).single('file')

export async function index(req, res, next) {
  try {
    const materials = await listMaterials(req.user.id, req.query.subjectId)
    res.json({ materials })
  } catch (err) {
    next(err)
  }
}

export async function show(req, res, next) {
  try {
    const material = await getMaterial(req.user.id, req.params.id)
    res.json({ material })
  } catch (err) {
    next(err)
  }
}

export async function upload(req, res, next) {
  try {
    const { subjectId } = req.body || {}

    if (!subjectId) {
      return res.status(400).json({ message: 'subjectId is required.' })
    }
    if (!req.file) {
      return res.status(400).json({ message: 'No file was uploaded.' })
    }
    if (!isAllowedMaterialType(req.file.mimetype)) {
      return res.status(400).json({
        message: `Unsupported file type. Allowed types: ${Object.values(ALLOWED_MATERIAL_MIME_TYPES).join(', ')}.`,
      })
    }
    if (!isValidMaterialSize(req.file.size)) {
      return res.status(400).json({
        message: `File is too large. Maximum size is ${Math.round(MAX_MATERIAL_SIZE_BYTES / (1024 * 1024))}MB.`,
      })
    }

    const material = await uploadMaterial(req.user.id, subjectId, req.file)

    // Automatic processing (Sprint 7A) — synchronous for now, acceptable
    // given the existing size limit. processDocument never throws, so a
    // failed extraction doesn't fail the upload response; it just comes
    // back with processing_status: 'failed' and a safe error message.
    // The uploaded file itself remains available either way.
    const processed = await processDocument(material)

    res.status(201).json({ material: processed })
  } catch (err) {
    next(err)
  }
}

/**
 * Sprint 8-18: YouTube Sources. POST /api/materials/youtube
 * { url } -> imports a YouTube video's transcript as a new material.
 *
 * Ownership/subjectId is required exactly like the file-upload path
 * above. The frontend's notion of "this is a valid YouTube URL" is
 * never trusted — extractVideoId() re-derives and validates everything
 * server-side. Every failure mode below is a real, typed error from the
 * adapter (see youtube-source-service.js) rather than a generic 500, so
 * the frontend can show something actionable instead of "something went
 * wrong."
 */
export async function importYoutube(req, res, next) {
  try {
    const { subjectId, url } = req.body || {}

    if (!subjectId) {
      return res.status(400).json({ message: 'subjectId is required.' })
    }
    if (typeof url !== 'string' || !url.trim()) {
      return res.status(400).json({ message: 'A YouTube URL is required.' })
    }

    let videoId
    try {
      videoId = extractVideoId(url.trim())
    } catch (err) {
      return res.status(err.status || 400).json({ message: err.message })
    }

    const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`

    const existing = await findYoutubeMaterialByUrl(req.user.id, subjectId, canonicalUrl)
    if (existing) {
      return res.status(409).json({ message: 'This video has already been added to this subject.', material: existing })
    }

    let acquired
    try {
      acquired = await acquireYoutubeSource(videoId)
    } catch (err) {
      // Typed errors from youtube-source-service.js (INVALID_URL,
      // UNSUPPORTED_DOMAIN, VIDEO_UNAVAILABLE, NO_TRANSCRIPT,
      // UPSTREAM_ERROR) already carry the right status + a safe,
      // user-facing message — never a raw provider error or stack.
      // Sprint 8-22: `retryable` (set on timeout/transient upstream
      // errors — see youtube-source-service.js) is passed through so
      // the frontend can tell the student this is worth trying again,
      // per Bug 1 requirement 7.
      return res.status(err.status || 502).json({
        message: err.message || 'Could not import this video.',
        retryable: Boolean(err.retryable),
      })
    }

    const material = await createYoutubeMaterial(req.user.id, subjectId, canonicalUrl, acquired)

    // Same automatic-processing convention as the file-upload path
    // (upload() above) — synchronous, never throws, comes back either
    // 'completed' or 'failed' with a safe error message either way.
    const processed = await processDocument(material)

    res.status(201).json({ material: processed })
  } catch (err) {
    next(err)
  }
}

/**
 * Sprint 8-19: Audio + Transcription. POST /api/materials/audio
 * multipart { subjectId, file } -> uploads the real audio file, then
 * transcribes it via the automatic processDocument() call below (same
 * "upload triggers processing" convention as upload() above — never
 * trusts the client's notion of file type; isAllowedAudioType() and
 * isValidAudioSize() re-check server-side regardless of what multer's
 * mimetype sniffing reported).
 */
export async function uploadAudio(req, res, next) {
  try {
    const { subjectId } = req.body || {}

    if (!subjectId) {
      return res.status(400).json({ message: 'subjectId is required.' })
    }
    if (!req.file) {
      return res.status(400).json({ message: 'No audio file was uploaded.' })
    }
    if (!isAllowedAudioType(req.file.mimetype)) {
      return res.status(400).json({
        message: `Unsupported audio format. Allowed types: ${[...new Set(Object.values(ALLOWED_AUDIO_MIME_TYPES))].join(', ')}.`,
      })
    }
    if (!isValidAudioSize(req.file.size)) {
      return res.status(400).json({
        message: `Audio file is too large. Maximum size is ${Math.round(MAX_AUDIO_SIZE_BYTES / (1024 * 1024))}MB.`,
      })
    }

    const material = await uploadAudioMaterial(req.user.id, subjectId, req.file)

    // Same automatic-processing convention as upload()/importYoutube()
    // above — synchronous, never throws. For audio this step is
    // transcription-then-chunk-then-embed (see
    // document-processing-service.js's audio branch), so it can take
    // meaningfully longer than a text document; the response simply
    // waits for it, same as every other material type today.
    const processed = await processDocument(material)

    res.status(201).json({ material: processed })
  } catch (err) {
    next(err)
  }
}

export async function update(req, res, next) {
  try {
    const { originalFilename } = req.body || {}

    if (!isValidFilename(originalFilename)) {
      return res.status(400).json({ message: 'File name is required (max 255 characters).' })
    }

    const material = await renameMaterial(req.user.id, req.params.id, originalFilename)
    res.json({ material })
  } catch (err) {
    next(err)
  }
}

export async function destroy(req, res, next) {
  try {
    await deleteMaterial(req.user.id, req.params.id)
    res.status(204).send()
  } catch (err) {
    next(err)
  }
}

export async function download(req, res, next) {
  try {
    const url = await getMaterialDownloadUrl(req.user.id, req.params.id)
    res.json({ url })
  } catch (err) {
    next(err)
  }
}

export async function process(req, res, next) {
  try {
    // Ownership + existence check — throws a 404 if the material doesn't
    // exist or doesn't belong to this user, before any processing runs.
    const material = await getMaterial(req.user.id, req.params.id)
    const updated = await processDocument(material)
    res.json({ material: updated })
  } catch (err) {
    next(err)
  }
}
