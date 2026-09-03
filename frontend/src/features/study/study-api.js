import { apiFetch } from '@/lib/api'

/**
 * Sprint 8-7. Thin client for the study_activity log (backend
 * routes/study.js) — real, persisted signals behind "Continue Studying,"
 * the dashboard's Study Progress panel, and the Material Study Hub's
 * Study Mode checklist. Same shape/conventions as materials-api.js and
 * chat-api.js: one exported function per endpoint, apiFetch handles auth.
 */

/**
 * Fire-and-forget by convention at call sites (not awaited/blocking UI) —
 * a failed activity log should never break the page the student is
 * actually using. Callers still get a real Promise back in case they
 * want to await it (e.g. quiz/flashcard completion, where it's fine to
 * wait a beat).
 *
 * @param {object} params
 * @param {string} [params.subjectId]
 * @param {string} [params.materialId]
 * @param {'material_viewed'|'summary_generated'|'quiz_completed'|'flashcard_session_completed'} params.activityType
 * @param {number} [params.score]
 * @param {number} [params.scoreTotal]
 * @param {number} [params.itemCount]
 */
export function logActivity({ subjectId, materialId, activityType, score, scoreTotal, itemCount }) {
  return apiFetch('/api/study/activity', {
    method: 'POST',
    body: JSON.stringify({ subjectId, materialId, activityType, score, scoreTotal, itemCount }),
  })
}

/**
 * @param {object} [params]
 * @param {string} [params.subjectId] scope to one subject (Subject Study Hub); omit for account-wide (Dashboard)
 * @param {number} [params.limit]
 * @returns {Promise<{ items: Array<{ materialId, materialName, subjectId, subjectName, activityType, lastActivityAt }> }>}
 */
export function getRecentActivity({ subjectId, limit } = {}) {
  const params = new URLSearchParams()
  if (subjectId) params.set('subjectId', subjectId)
  if (limit) params.set('limit', String(limit))
  const query = params.toString()
  return apiFetch(`/api/study/recent${query ? `?${query}` : ''}`)
}

/**
 * Sprint 8-9 — chronological "Recent Activity" feed for the Dashboard.
 * Distinct from getRecentActivity() above: that one dedupes to one row
 * per material (built for "Continue Studying"); this returns the real
 * individual events in order, including score/itemCount so the UI can
 * build a human-readable line per event without a second request.
 *
 * @param {object} [params]
 * @param {number} [params.limit]
 * @returns {Promise<{ items: Array<{ id, activityType, materialId, materialName, subjectId, subjectName, score, scoreTotal, itemCount, createdAt }> }>}
 */
export function getActivityFeed({ limit } = {}) {
  const params = new URLSearchParams()
  if (limit) params.set('limit', String(limit))
  const query = params.toString()
  return apiFetch(`/api/study/feed${query ? `?${query}` : ''}`)
}

/**
 * @returns {Promise<{ quizzesCompleted: number, flashcardSessionsCompleted: number, materialsStudied: number }>}
 */
export function getStudyStats() {
  return apiFetch('/api/study/stats')
}

/**
 * @param {string} materialId
 * @returns {Promise<{ summary: { summaryGenerated: boolean, quizCompleted: boolean, flashcardSessionCompleted: boolean } }>}
 */
export function getMaterialActivitySummary(materialId) {
  return apiFetch(`/api/study/materials/${materialId}/activity-summary`)
}

/**
 * Sprint 8-13 — Progress & Learning Analytics. All five endpoints below
 * are read-only and derived entirely from the existing study_activity
 * log (see backend/src/services/study/study-activity-service.js).
 *
 * @param {object} [params]
 * @param {string} [params.subjectId]
 * @returns {Promise<{ quizzesCompleted, totalQuestionsAttempted, averageScorePercent, bestScorePercent, recentTrend, byMaterial }>}
 */
export function getQuizAnalytics({ subjectId } = {}) {
  const params = new URLSearchParams()
  if (subjectId) params.set('subjectId', subjectId)
  const query = params.toString()
  return apiFetch(`/api/study/quiz-analytics${query ? `?${query}` : ''}`)
}

/**
 * @param {object} [params]
 * @param {string} [params.subjectId]
 * @returns {Promise<{ sessionsCompleted, cardsReviewed, lastReviewedAt, recentSessions, byMaterial }>}
 */
export function getFlashcardAnalytics({ subjectId } = {}) {
  const params = new URLSearchParams()
  if (subjectId) params.set('subjectId', subjectId)
  const query = params.toString()
  return apiFetch(`/api/study/flashcard-analytics${query ? `?${query}` : ''}`)
}

/**
 * @returns {Promise<{ currentStreak: number, studiedToday: boolean, last7Days: Array<{ date, label, studied }> }>}
 */
export function getStudyStreak() {
  return apiFetch('/api/study/streak')
}

/**
 * @param {object} [params]
 * @param {string} [params.subjectId]
 * @param {number} [params.limit]
 * @returns {Promise<{ items: Array<{ materialId, materialName, subjectId, subjectName, attempts, averagePercent, bestPercent, lastAttemptAt }> }>}
 */
export function getWeakTopics({ subjectId, limit } = {}) {
  const params = new URLSearchParams()
  if (subjectId) params.set('subjectId', subjectId)
  if (limit) params.set('limit', String(limit))
  const query = params.toString()
  return apiFetch(`/api/study/weak-topics${query ? `?${query}` : ''}`)
}

/**
 * @param {object} [params]
 * @param {number} [params.limit]
 * @returns {Promise<{ items: Array<{ type: 'weak_topic'|'stale_review', materialId, materialName, subjectId, subjectName, reason }> }>}
 */
export function getRecommendations({ limit } = {}) {
  const params = new URLSearchParams()
  if (limit) params.set('limit', String(limit))
  const query = params.toString()
  return apiFetch(`/api/study/recommendations${query ? `?${query}` : ''}`)
}

/**
 * Sprint 8-20 — Learning Intelligence. A single scored, explainable list
 * combining weak quiz performance, staleness, never-studied materials,
 * and pending study-plan tasks — see study-activity-service.js's
 * getLearningPriorities() for the (deterministic, documented) scoring.
 * Distinct from getRecommendations() above (Sprint 8-13), which is
 * unchanged and still backs the Progress page's original "Needs Review"
 * card.
 *
 * @param {object} [params]
 * @param {string} [params.subjectId]
 * @param {string} [params.materialId] scope to one material (Material Detail's contextual hint)
 * @param {number} [params.limit]
 * @returns {Promise<{
 *   items: Array<{ materialId, materialName, subjectId, subjectName, priorityScore, type: 'weak_topic'|'stale_review'|'never_studied'|'plan_task_pending', signals: string[], reason }>,
 *   counts: { weak: number, neverStudied: number, planTasksPending: number }
 * }>}
 */
export function getLearningPriorities({ subjectId, materialId, limit } = {}) {
  const params = new URLSearchParams()
  if (subjectId) params.set('subjectId', subjectId)
  if (materialId) params.set('materialId', materialId)
  if (limit) params.set('limit', String(limit))
  const query = params.toString()
  return apiFetch(`/api/study/learning-priorities${query ? `?${query}` : ''}`)
}
