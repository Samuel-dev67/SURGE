import { apiFetch } from '@/lib/api'

/**
 * Rich Notes (Sprint 8-11). Same one-function-per-endpoint convention as
 * chat-api.js/study-api.js — apiFetch() handles auth for all four calls.
 */

/**
 * Generates (and persists) a fresh notes document for a material,
 * replacing any previously generated/saved notes for it.
 *
 * @param {string} materialId
 * @returns {Promise<{ notes: object }>}
 */
export function generateNotes(materialId) {
  return apiFetch('/api/notes/generate', {
    method: 'POST',
    body: JSON.stringify({ materialId }),
  })
}

/**
 * Regenerates a single section, focused on its current heading. Does not
 * persist — the caller applies the returned section into local editor
 * state and still needs to call saveNotes() to keep it.
 *
 * @param {string} materialId
 * @param {string} heading
 * @returns {Promise<{ section: object }>}
 */
export function regenerateSection(materialId, heading) {
  return apiFetch(`/api/notes/${materialId}/sections/regenerate`, {
    method: 'POST',
    body: JSON.stringify({ heading }),
  })
}

/**
 * @param {string} materialId
 * @returns {Promise<{ notes: object|null }>} notes is null if none have been generated yet
 */
export function getNotes(materialId) {
  return apiFetch(`/api/notes/${materialId}`)
}

/**
 * Saves the student's edited notes.
 *
 * @param {string} materialId
 * @param {{ title: string, sections: object[] }} content
 * @returns {Promise<{ notes: object }>}
 */
export function saveNotes(materialId, { title, sections }) {
  return apiFetch(`/api/notes/${materialId}`, {
    method: 'PUT',
    body: JSON.stringify({ title, sections }),
  })
}
