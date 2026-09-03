import { apiFetch } from '@/lib/api'

/**
 * Web Research (Sprint 8-16). Plain request/response — one search plus
 * one Gemini call per request server-side, so (unlike chat-api.js's
 * sendMessage) this needs no streaming/NDJSON handling and goes through
 * the shared apiFetch() helper directly, same shape as
 * summarizeMaterial()/generateQuiz() in chat-api.js.
 *
 * @param {object} params
 * @param {string} params.query
 * @param {string} [params.subjectId] - omit for web-only research
 * @returns {Promise<{ answer: string|null, noSourcesFound: boolean, materialCitations: object[], webSources: object[], truncated: boolean }>}
 */
export function askResearch({ query, subjectId }) {
  return apiFetch('/api/ai/research', {
    method: 'POST',
    body: JSON.stringify({ query, subjectId }),
  })
}
