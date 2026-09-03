import { apiFetch } from '@/lib/api'

/**
 * Smart Study (Sprint 8-12). Same one-function-per-endpoint convention
 * as chat-api.js/study-api.js/notes-api.js — apiFetch() handles auth for
 * both calls.
 */

/**
 * The topic list for a material's Smart Study session — the headings of
 * its saved Rich Notes sections, or an empty array if no notes have been
 * generated for this material yet (a normal state, not an error; the
 * page falls back to a single "Study the whole material" option).
 *
 * @param {string} materialId
 * @returns {Promise<{ topics: string[] }>}
 */
export function getTopics(materialId) {
  return apiFetch(`/api/ai/smart-study/topics/${materialId}`)
}

/**
 * Generates one Smart Study concept step: an explanation (in the
 * requested explanation mode), an optional worked example, and one
 * interactive multiple-choice question. The student's answer is scored
 * client-side against `question.correctAnswer` — there is no separate
 * "submit answer" endpoint, same pattern as the Quiz Generator.
 *
 * @param {object} params
 * @param {string} params.materialId
 * @param {string} params.mode - one of EXPLANATION_MODES' keys
 * @param {string|null} [params.topic] - a Rich Notes section heading, or omitted/null for "whole material"
 * @param {string[]} [params.coveredConcepts] - concept headings already delivered this session
 * @returns {Promise<{ concept: object, truncated: boolean }>}
 */
export function generateConcept({ materialId, mode, topic, coveredConcepts }) {
  return apiFetch('/api/ai/smart-study/concept', {
    method: 'POST',
    body: JSON.stringify({ materialId, mode, topic: topic || undefined, coveredConcepts }),
  })
}
