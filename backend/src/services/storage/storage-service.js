import { supabaseAdmin } from '../../db/supabase-client.js'

const BUCKET = 'study-materials'

/**
 * Storage Service — the ONLY layer permitted to call supabaseAdmin.storage
 * directly. Everything else (Materials Service today; anything else later)
 * goes through the methods here.
 *
 * Today, uploadFile() takes a buffer and pushes it to Storage from the
 * backend. If a future sprint moves to signed-URL uploads (frontend
 * uploads directly to Storage), that becomes a new method here —
 * e.g. createUploadUrl(path, contentType) returning a signed upload URL —
 * without Materials Service or any controller needing to change, since
 * they only ever call this module's exported functions, never the
 * Supabase Storage client itself.
 */

export function buildStoragePath(userId, subjectId, filename) {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_')
  return `${userId}/${subjectId}/${Date.now()}-${safeName}`
}

export async function uploadFile(path, buffer, contentType) {
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, buffer, { contentType, upsert: false })

  if (error) {
    throw Object.assign(new Error(`Upload failed: ${error.message}`), { status: 500 })
  }
}

export async function deleteFile(path) {
  const { error } = await supabaseAdmin.storage.from(BUCKET).remove([path])

  if (error) {
    throw Object.assign(new Error(`Could not delete file from storage: ${error.message}`), {
      status: 500,
    })
  }
}

export async function getDownloadUrl(path, expiresInSeconds = 60 * 5) {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(path, expiresInSeconds)

  if (error) {
    throw Object.assign(new Error(`Could not create download link: ${error.message}`), {
      status: 500,
    })
  }
  return data.signedUrl
}

/**
 * Retrieves the actual file bytes as a Buffer. Added in Sprint 7A —
 * document processing is the first caller that needs file contents
 * server-side rather than just a signed URL for the browser.
 */
export async function downloadFile(path) {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(path)

  if (error) {
    throw Object.assign(new Error(`Could not download file: ${error.message}`), { status: 500 })
  }

  const arrayBuffer = await data.arrayBuffer()
  return Buffer.from(arrayBuffer)
}
