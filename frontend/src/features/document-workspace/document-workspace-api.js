import { apiFetch } from '@/lib/api'

/**
 * Sprint 8-23: Document Workspace. Same one-function-per-endpoint
 * convention as notes-api.js/chat-api.js — apiFetch() handles auth for
 * every call. Backend routes live under /api/workspace (routes/workspace.js).
 */

/**
 * @param {string} materialId
 * @returns {Promise<{ annotations: object[] }>}
 */
export function listAnnotations(materialId) {
  return apiFetch(`/api/workspace/${materialId}/annotations`)
}

/**
 * @param {string} materialId
 * @param {{ type: string, pageOrSection: number, position: object, content?: string|null, style?: object }} annotation
 * @returns {Promise<{ annotation: object }>}
 */
export function createAnnotation(materialId, annotation) {
  return apiFetch(`/api/workspace/${materialId}/annotations`, {
    method: 'POST',
    body: JSON.stringify(annotation),
  })
}

/**
 * @param {string} materialId
 * @param {string} annotationId
 * @param {object} patch - only the fields being changed
 * @returns {Promise<{ annotation: object }>}
 */
export function updateAnnotation(materialId, annotationId, patch) {
  return apiFetch(`/api/workspace/${materialId}/annotations/${annotationId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

/**
 * @param {string} materialId
 * @param {string} annotationId
 */
export function deleteAnnotation(materialId, annotationId) {
  return apiFetch(`/api/workspace/${materialId}/annotations/${annotationId}`, { method: 'DELETE' })
}

/**
 * Annotated-copy export (PDF only — see backend export-service.js).
 * Returns the newly created study_materials row for the annotated copy.
 *
 * @param {string} materialId
 * @returns {Promise<{ material: object }>}
 */
export function exportAnnotatedCopy(materialId) {
  return apiFetch(`/api/workspace/${materialId}/export`, { method: 'POST' })
}
