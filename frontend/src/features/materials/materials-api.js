import { apiFetch } from '@/lib/api'
import { supabase } from '@/lib/supabase'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000'

export function listMaterials(subjectId) {
  const query = subjectId ? `?subjectId=${encodeURIComponent(subjectId)}` : ''
  return apiFetch(`/api/materials${query}`)
}

export function getMaterial(id) {
  return apiFetch(`/api/materials/${id}`)
}

export function renameMaterial(id, originalFilename) {
  return apiFetch(`/api/materials/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ originalFilename }),
  })
}

export function deleteMaterial(id) {
  return apiFetch(`/api/materials/${id}`, { method: 'DELETE' })
}

// Reuses the existing Sprint 7A processing endpoint — no new backend
// route for this sprint's Reprocess action.
export function processMaterial(id) {
  return apiFetch(`/api/materials/${id}/process`, { method: 'POST' })
}

export function getDownloadUrl(id) {
  return apiFetch(`/api/materials/${id}/download`)
}

// Sprint 8-18: YouTube Sources. Goes through the shared apiFetch() helper
// (unlike uploadMaterial above) since this is a plain JSON POST — no
// multipart/progress needs. The backend re-validates the URL server-side
// regardless of anything checked client-side.
export function importYoutubeMaterial(subjectId, url) {
  return apiFetch('/api/materials/youtube', {
    method: 'POST',
    body: JSON.stringify({ subjectId, url }),
  })
}

/**
 * Upload can't go through the shared apiFetch() helper (lib/api.js) — it
 * needs multipart/form-data (no Content-Type: application/json) and
 * upload-progress events, which plain fetch doesn't expose. Uses
 * XMLHttpRequest directly for the progress callback instead.
 */
export function uploadMaterial(subjectId, file, onProgress) {
  return uploadFileToEndpoint('/api/materials/upload', subjectId, file, onProgress)
}

/**
 * Sprint 8-19: Audio + Transcription. Same multipart/XHR shape as
 * uploadMaterial above (audio needs upload-progress too — a lecture
 * recording can be a much larger, slower upload than a typical PDF) —
 * shares uploadFileToEndpoint() rather than duplicating the XHR
 * plumbing for a second time.
 */
export function uploadAudioMaterial(subjectId, file, onProgress) {
  return uploadFileToEndpoint('/api/materials/audio', subjectId, file, onProgress)
}

function uploadFileToEndpoint(path, subjectId, file, onProgress) {
  return new Promise((resolve, reject) => {
    supabase.auth.getSession().then(({ data }) => {
      const token = data?.session?.access_token

      const formData = new FormData()
      formData.append('subjectId', subjectId)
      formData.append('file', file)

      const xhr = new XMLHttpRequest()
      xhr.open('POST', `${API_BASE_URL}${path}`)
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100))
      }

      xhr.onload = () => {
        try {
          const body = JSON.parse(xhr.responseText || '{}')
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(body)
          } else {
            reject(new Error(body.message || `Upload failed with status ${xhr.status}`))
          }
        } catch {
          reject(new Error('Upload failed — could not parse server response.'))
        }
      }
      xhr.onerror = () => reject(new Error('Upload failed — network error.'))

      xhr.send(formData)
    })
  })
}
