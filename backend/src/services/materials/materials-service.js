import { supabaseAdmin } from '../../db/supabase-client.js'
import { getSubject } from '../subjects/subjects-service.js'
import * as storageService from '../storage/storage-service.js'
import { MAX_MATERIAL_SIZE_BYTES } from '../../utils/validators.js'

/**
 * Same ownership-scoping reasoning as subjects-service.js: supabaseAdmin
 * uses the service role key and bypasses RLS, so every query here filters
 * by user_id explicitly rather than relying on RLS alone.
 */

export async function listMaterials(userId, subjectId) {
  let query = supabaseAdmin.from('study_materials').select('*').eq('user_id', userId)
  if (subjectId) query = query.eq('subject_id', subjectId)

  const { data, error } = await query.order('created_at', { ascending: false })
  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data
}

export async function getMaterial(userId, id) {
  const { data, error } = await supabaseAdmin
    .from('study_materials')
    .select('*')
    .eq('user_id', userId)
    .eq('id', id)
    .maybeSingle()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  if (!data) throw Object.assign(new Error('Material not found.'), { status: 404 })
  return data
}

export async function uploadMaterial(userId, subjectId, file) {
  // Confirms the subject exists AND belongs to this user first — a clean
  // 404 rather than silently uploading into a subject the user doesn't own.
  await getSubject(userId, subjectId)

  const storagePath = storageService.buildStoragePath(userId, subjectId, file.originalname)
  await storageService.uploadFile(storagePath, file.buffer, file.mimetype)

  const { data, error } = await supabaseAdmin
    .from('study_materials')
    .insert({
      subject_id: subjectId,
      user_id: userId,
      original_filename: file.originalname,
      storage_path: storagePath,
      mime_type: file.mimetype,
      file_size: file.size,
    })
    .select()
    .single()

  if (error) {
    // Roll back the uploaded file so a failed DB insert doesn't leave an
    // orphaned object in Storage.
    await storageService.deleteFile(storagePath).catch(() => {})
    throw Object.assign(new Error(error.message), { status: 500 })
  }

  return data
}

/**
 * Sprint 8-18: YouTube Sources. Dedup check — a subject shouldn't end up
 * with the same YouTube video imported twice. Scoped by (user_id,
 * subject_id, source_url) via the partial index migration 0015 adds.
 * Not a database-level unique constraint (a student could conceivably
 * want a video removed and re-added), just a pre-check the controller
 * turns into a clean 409.
 */
export async function findYoutubeMaterialByUrl(userId, subjectId, sourceUrl) {
  const { data, error } = await supabaseAdmin
    .from('study_materials')
    .select('*')
    .eq('user_id', userId)
    .eq('subject_id', subjectId)
    .eq('source_type', 'youtube')
    .eq('source_url', sourceUrl)
    .maybeSingle()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data
}

/**
 * Sprint 8-18: YouTube Sources. Creates a material from an already-
 * acquired YouTube transcript (see youtube-source-service.js — this
 * function never talks to YouTube itself). Deliberately reuses the
 * EXISTING upload/storage/processing pipeline rather than building a
 * parallel one:
 *
 * The transcript is written to the same private storage bucket as any
 * uploaded file, as a plain `text/plain` object. The resulting
 * study_materials row is indistinguishable, from the processing
 * pipeline's point of view, from a student uploading a .txt file — same
 * mime_type, same storage_path shape, same processing_status lifecycle.
 * document-processing-service.js's existing parseTxt/chunking/embedding
 * path handles it with no changes. Only `source_type`/`source_url`/
 * `source_metadata` (migration 0015) record where it actually came from,
 * for the UI to show a YouTube badge instead of a TXT badge.
 */
export async function createYoutubeMaterial(userId, subjectId, sourceUrl, acquired) {
  await getSubject(userId, subjectId)

  const safeTitle = (acquired.title || `YouTube video ${acquired.videoId}`).trim().slice(0, 255)
  const buffer = Buffer.from(acquired.transcript, 'utf-8')

  if (buffer.length > MAX_MATERIAL_SIZE_BYTES) {
    // Should not happen given MAX_TRANSCRIPT_CHARS in
    // youtube-source-service.js, but this is the same safety ceiling
    // every uploaded file is held to — never bypass it for an imported
    // source.
    throw Object.assign(new Error('Transcript is too large to import.'), { status: 422 })
  }

  const storagePath = storageService.buildStoragePath(userId, subjectId, `${safeTitle || acquired.videoId}.txt`)
  await storageService.uploadFile(storagePath, buffer, 'text/plain')

  const { data, error } = await supabaseAdmin
    .from('study_materials')
    .insert({
      subject_id: subjectId,
      user_id: userId,
      original_filename: safeTitle,
      storage_path: storagePath,
      mime_type: 'text/plain',
      file_size: buffer.length,
      source_type: 'youtube',
      source_url: sourceUrl,
      source_metadata: {
        video_id: acquired.videoId,
        author: acquired.author || null,
        duration_seconds: acquired.durationSeconds ?? null,
        thumbnail_url: acquired.thumbnailUrl || null,
        transcript_truncated: Boolean(acquired.transcriptTruncated),
      },
    })
    .select()
    .single()

  if (error) {
    await storageService.deleteFile(storagePath).catch(() => {})
    throw Object.assign(new Error(error.message), { status: 500 })
  }

  return data
}

/**
 * Sprint 8-19: Audio + Transcription. Unlike createYoutubeMaterial
 * (which stores the *acquired transcript* as the storage object,
 * converting the source to a text/plain file before it's ever
 * persisted), this stores the REAL uploaded audio file — mime_type stays
 * 'audio/mpeg'/'audio/wav', so the original recording remains
 * downloadable/playable via the existing getMaterialDownloadUrl. The
 * transcript comes later, produced by document-processing-service.js's
 * audio branch and written to the existing `extracted_text` column,
 * exactly like a PDF's extracted text. No transcript exists yet at
 * insert time — processing_status starts 'pending', same as any other
 * upload, and processDocument() (invoked by the controller right after
 * this) is what actually transcribes it.
 */
export async function uploadAudioMaterial(userId, subjectId, file) {
  await getSubject(userId, subjectId)

  const storagePath = storageService.buildStoragePath(userId, subjectId, file.originalname)
  await storageService.uploadFile(storagePath, file.buffer, file.mimetype)

  const { data, error } = await supabaseAdmin
    .from('study_materials')
    .insert({
      subject_id: subjectId,
      user_id: userId,
      original_filename: file.originalname,
      storage_path: storagePath,
      mime_type: file.mimetype,
      file_size: file.size,
      source_type: 'audio',
    })
    .select()
    .single()

  if (error) {
    await storageService.deleteFile(storagePath).catch(() => {})
    throw Object.assign(new Error(error.message), { status: 500 })
  }

  return data
}

export async function renameMaterial(userId, id, newFilename) {
  await getMaterial(userId, id)

  const { data, error } = await supabaseAdmin
    .from('study_materials')
    .update({ original_filename: newFilename.trim() })
    .eq('user_id', userId)
    .eq('id', id)
    .select()
    .single()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data
}

export async function deleteMaterial(userId, id) {
  const material = await getMaterial(userId, id)

  await storageService.deleteFile(material.storage_path)

  const { error } = await supabaseAdmin.from('study_materials').delete().eq('user_id', userId).eq('id', id)
  if (error) throw Object.assign(new Error(error.message), { status: 500 })
}

export async function getMaterialDownloadUrl(userId, id) {
  const material = await getMaterial(userId, id)
  return storageService.getDownloadUrl(material.storage_path)
}

/**
 * Added in Sprint 7C-4. Batch lookup used to attach a display name
 * (original_filename) to citation metadata after retrieval. Ownership-
 * scoped like the rest of this file — a chunk's materialId is trusted
 * data from our own document_chunks table, but this still filters by
 * user_id so a citation can never surface another user's filename.
 * Returns a Map keyed by material id for O(1) lookup; missing/foreign
 * ids are simply absent from the map rather than throwing, since a
 * citation with an unresolved name should degrade gracefully, not break
 * the chat response.
 *
 * @param {string} userId
 * @param {string[]} ids
 * @returns {Promise<Map<string, { id: string, original_filename: string }>>}
 */
export async function getMaterialsByIds(userId, ids) {
  const uniqueIds = [...new Set(ids)].filter(Boolean)
  if (uniqueIds.length === 0) return new Map()

  const { data, error } = await supabaseAdmin
    .from('study_materials')
    .select('id, original_filename')
    .eq('user_id', userId)
    .in('id', uniqueIds)

  if (error) throw Object.assign(new Error(error.message), { status: 500 })

  return new Map((data || []).map((m) => [m.id, m]))
}

/**
 * Added in Sprint 7A. Not ownership-scoped by design — this is called
 * internally by Document Processing Service after ownership was already
 * verified by the caller (the controller fetches the material via
 * getMaterial(userId, id) first, which throws 404 if not owned). This
 * mirrors how getSubject() is used as a pre-check elsewhere in this file.
 */
export async function updateProcessingState(materialId, patch) {
  const { data, error } = await supabaseAdmin
    .from('study_materials')
    .update(patch)
    .eq('id', materialId)
    .select()
    .single()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data
}
