import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { requireAuth } from '../middleware/require-auth.js'
import { MAX_MATERIAL_SIZE_BYTES, MAX_AUDIO_SIZE_BYTES } from '../utils/validators.js'
import {
  uploadMiddleware,
  uploadAudioMiddleware,
  index,
  show,
  upload,
  uploadAudio,
  importYoutube,
  update,
  destroy,
  download,
  process,
} from '../controllers/materials-controller.js'

const router = Router()

router.use(requireAuth)

// Sprint 8-18: same "dedicated stricter limiter for a genuinely
// expensive/abusable route" convention as routes/ai.js's aiLimiter — a
// YouTube import makes real outbound requests to YouTube AND (via
// processDocument) the same embedding calls a file upload triggers, so
// it shares that cost profile, not the general 300/15min API limiter.
const youtubeImportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many YouTube imports. Please wait a few minutes and try again.' },
})

router.get('/', index)
router.get('/:id', show)
router.get('/:id/download', download)

router.post(
  '/upload',
  (req, res, next) => {
    uploadMiddleware(req, res, (err) => {
      if (!err) return next()

      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          message: `File is too large. Maximum size is ${Math.round(MAX_MATERIAL_SIZE_BYTES / (1024 * 1024))}MB.`,
        })
      }
      return res.status(400).json({ message: err.message || 'Upload failed.' })
    })
  },
  upload
)

router.post('/youtube', youtubeImportLimiter, importYoutube)

// Sprint 8-19: same "dedicated stricter limiter for a genuinely
// expensive/abusable route" convention as youtubeImportLimiter above —
// audio upload triggers local Whisper transcription (CPU-bound, can run
// for a while on a longer recording) AND the same embedding calls any
// material triggers, so it gets an even tighter budget than YouTube
// import, not the general 300/15min API limiter.
const audioUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many audio uploads. Please wait a few minutes and try again.' },
})

router.post(
  '/audio',
  audioUploadLimiter,
  (req, res, next) => {
    uploadAudioMiddleware(req, res, (err) => {
      if (!err) return next()

      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          message: `Audio file is too large. Maximum size is ${Math.round(MAX_AUDIO_SIZE_BYTES / (1024 * 1024))}MB.`,
        })
      }
      return res.status(400).json({ message: err.message || 'Upload failed.' })
    })
  },
  uploadAudio
)

router.patch('/:id', update)
router.delete('/:id', destroy)
router.post('/:id/process', process)

export default router
