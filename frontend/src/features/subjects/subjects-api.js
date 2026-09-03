import { apiFetch } from '@/lib/api'

export function listSubjects() {
  return apiFetch('/api/subjects')
}

export function getSubject(id) {
  return apiFetch(`/api/subjects/${id}`)
}

export function createSubject(payload) {
  return apiFetch('/api/subjects', { method: 'POST', body: JSON.stringify(payload) })
}

export function updateSubject(id, payload) {
  return apiFetch(`/api/subjects/${id}`, { method: 'PATCH', body: JSON.stringify(payload) })
}

export function deleteSubject(id) {
  return apiFetch(`/api/subjects/${id}`, { method: 'DELETE' })
}
