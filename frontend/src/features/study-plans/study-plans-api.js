import { apiFetch } from '@/lib/api'

/**
 * Sprint 8-14 — Study Planning & Calendar. Thin client for
 * /api/study-plans, same one-function-per-endpoint convention as every
 * other *-api.js file in this app (subjects-api.js, study-api.js, etc).
 */

/**
 * @param {object} params
 * @param {string} params.title
 * @param {string} params.startDate 'YYYY-MM-DD'
 * @param {string} params.targetDate 'YYYY-MM-DD'
 * @param {number[]} params.availableDays 0 (Sun) - 6 (Sat)
 * @param {number} params.minutesPerDay
 * @param {string[]} [params.subjectIds]
 * @param {string[]} [params.materialIds]
 */
export function createStudyPlan(payload) {
  return apiFetch('/api/study-plans', { method: 'POST', body: JSON.stringify(payload) })
}

export function listStudyPlans() {
  return apiFetch('/api/study-plans')
}

export function getStudyPlan(id) {
  return apiFetch(`/api/study-plans/${id}`)
}

export function updateStudyPlanStatus(id, status) {
  return apiFetch(`/api/study-plans/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
}

export function deleteStudyPlan(id) {
  return apiFetch(`/api/study-plans/${id}`, { method: 'DELETE' })
}

/**
 * Rebuilds a plan's schedule from today forward (completed tasks are
 * preserved). Optionally adjust the plan's own fields at the same time.
 * @param {string} id
 * @param {object} [overrides]
 */
export function regenerateStudyPlan(id, overrides = {}) {
  return apiFetch(`/api/study-plans/${id}/regenerate`, { method: 'POST', body: JSON.stringify(overrides) })
}

export function updateTaskStatus(planId, taskId, status) {
  return apiFetch(`/api/study-plans/${planId}/tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify({ status }) })
}

export function getTodayTasks() {
  return apiFetch('/api/study-plans/today')
}

export function getUpcomingTasks({ days } = {}) {
  const query = days ? `?days=${encodeURIComponent(days)}` : ''
  return apiFetch(`/api/study-plans/upcoming${query}`)
}
