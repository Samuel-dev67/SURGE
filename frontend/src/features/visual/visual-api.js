import { apiFetch } from '@/lib/api'

/**
 * Visual Learning (Sprint 8-15). Same one-function-per-endpoint
 * convention as smart-study-api.js/study-plans-api.js — apiFetch()
 * handles auth.
 */

/**
 * Generates one structured visual explanation for a material — a
 * concept map, process flowchart, hierarchy, or compare/contrast
 * layout, grounded in the material's own content. The diagram itself is
 * structured data (`visual.nodes`/`visual.edges`), never markup — see
 * features/visual/components/visual-diagram.jsx for how it's rendered.
 *
 * @param {object} params
 * @param {string} params.materialId
 * @param {'concept_map'|'flowchart'|'hierarchy'|'compare_contrast'} params.visualType
 * @param {string|null} [params.topic] - a Rich Notes section heading, or omitted/null for "whole material"
 * @returns {Promise<{ visual: object, truncated: boolean }>}
 */
export function generateVisual({ materialId, visualType, topic }) {
  return apiFetch('/api/ai/visual', {
    method: 'POST',
    body: JSON.stringify({ materialId, visualType, topic: topic || undefined }),
  })
}
