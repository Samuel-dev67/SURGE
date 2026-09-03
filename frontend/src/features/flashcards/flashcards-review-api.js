import { apiFetch } from '@/lib/api'

/**
 * Sprint 8-21: FSRS Spaced Repetition. Thin client for
 * backend/src/routes/flashcards.js — persistence/scheduling only, kept
 * as its own module distinct from chat-api.js's generateFlashcards()
 * (which stays the ephemeral Gemini-generation call). Same
 * one-function-per-endpoint / apiFetch-handles-auth convention as every
 * other *-api.js module in this app.
 */

/**
 * Persists a batch of already-generated (question/answer/citations)
 * flashcards as real, reviewable FSRS cards. Safe to call repeatedly for
 * the same material — the backend dedupes by question text and only
 * inserts genuinely new cards.
 *
 * @param {object} params
 * @param {string} params.materialId
 * @param {Array<{ question: string, answer: string, citations?: object[] }>} params.flashcards
 * @returns {Promise<{ savedCount: number, skippedCount: number, cards: object[] }>}
 */
export function saveFlashcards({ materialId, flashcards }) {
  return apiFetch('/api/flashcards/save', {
    method: 'POST',
    body: JSON.stringify({ materialId, flashcards }),
  })
}

/**
 * @param {string} materialId
 * @returns {Promise<{ cards: object[] }>}
 */
export function listFlashcards(materialId) {
  return apiFetch(`/api/flashcards/${materialId}`)
}

/**
 * The real due queue — cards whose FSRS `due` timestamp has passed.
 *
 * @param {object} [params]
 * @param {string} [params.materialId] - scope to one material; omit for account-wide
 * @param {number} [params.limit]
 * @returns {Promise<{ cards: object[], dueCount: number }>}
 */
export function getDueFlashcards({ materialId, limit } = {}) {
  const params = new URLSearchParams()
  if (materialId) params.set('materialId', materialId)
  if (limit) params.set('limit', String(limit))
  const query = params.toString()
  return apiFetch(`/api/flashcards/due${query ? `?${query}` : ''}`)
}

/**
 * @param {object} [params]
 * @param {string} [params.materialId]
 * @returns {Promise<{ totalCards: number, dueCount: number, reviewedCards: number }>}
 */
export function getFlashcardStats({ materialId } = {}) {
  const query = materialId ? `?materialId=${encodeURIComponent(materialId)}` : ''
  return apiFetch(`/api/flashcards/stats${query}`)
}

/**
 * Records one real FSRS review and returns the updated card (new due
 * date, stability, difficulty, state).
 *
 * @param {string} cardId
 * @param {1|2|3|4} rating - 1 Again, 2 Hard, 3 Good, 4 Easy
 * @returns {Promise<{ card: object }>}
 */
export function reviewFlashcard(cardId, rating) {
  return apiFetch(`/api/flashcards/${cardId}/review`, {
    method: 'POST',
    body: JSON.stringify({ rating }),
  })
}

/**
 * Logs a real 'flashcard_review_session_completed' study_activity event.
 * Fire-and-forget by convention (matches study-api.js's logActivity) —
 * a logging failure should never block the "session complete" screen.
 *
 * @param {object} params
 * @param {string} [params.subjectId]
 * @param {string} [params.materialId]
 * @param {number} params.reviewedCount
 */
export function logReviewSessionComplete({ subjectId, materialId, reviewedCount }) {
  return apiFetch('/api/flashcards/review-session-complete', {
    method: 'POST',
    body: JSON.stringify({ subjectId, materialId, reviewedCount }),
  })
}
