import { getMaterial, getMaterialsByIds } from '../materials/materials-service.js'
import { getSubject } from '../subjects/subjects-service.js'
import { getAllMaterialChunks } from '../retrieval/retrieval-service.js'
import { buildVisualPrompt } from './prompt-builder.js'
import { generateOnce } from './gemini-service.js'
import {
  isValidVisualType,
  isValidVisualTopic,
  isValidVisualNodeGroup,
  VISUAL_MIN_NODES,
  VISUAL_MAX_NODES,
  VISUAL_MAX_EDGES,
  VISUAL_TITLE_MAX_LENGTH,
  VISUAL_EXPLANATION_MAX_LENGTH,
  VISUAL_NODE_ID_MAX_LENGTH,
  VISUAL_NODE_LABEL_MAX_LENGTH,
  VISUAL_NODE_DESCRIPTION_MAX_LENGTH,
  VISUAL_EDGE_LABEL_MAX_LENGTH,
} from '../../utils/validators.js'

/**
 * Visual Learning (Sprint 8-15).
 *
 * Turns study material into a small, structured diagram — a concept map,
 * process flowchart, hierarchy, or compare/contrast layout. Per Phase 0
 * inspection (see SPRINT_HISTORY.md's Sprint 8-15 entry), this is
 * genuinely new capability with no prior visual/diagram infrastructure
 * anywhere in the repo, and deliberately reuses everything it can:
 *   - grounding/retrieval: getAllMaterialChunks, the same full-document
 *     read path Notes/Quiz/Flashcards/Smart Study already use
 *   - the AI client: gemini-service.js's generateOnce — no second Gemini
 *     client, no image-generation provider
 *   - prompt-injection framing and non-fabrication rules: identical
 *     wording/structure to every other prompt in prompt-builder.js
 *   - citation shape/enrichment: the same { excerptNumber, materialId,
 *     subjectId, chunkIndex, similarity, materialName } shape every
 *     other AI generation service in this app already returns
 *   - ownership/processing checks: materials-service's getMaterial(userId, id)
 *
 * The model NEVER returns markup (no HTML/SVG/Mermaid) — only a small
 * JSON graph (nodes + edges), which this file validates and bounds
 * before the frontend renders it as SVG from the validated data itself
 * (features/visual/components/visual-diagram.jsx). There is no
 * dangerouslySetInnerHTML anywhere in that path — see Part 12/the
 * sprint's Security section in SPRINT_HISTORY.md.
 *
 * Not persisted — same "generated on demand, no natural existing
 * column/table for it" reasoning quiz-service.js/smart-study-service.js
 * document for their own generated content. Only a successful
 * generation is logged as one study_activity row (see migration 0014),
 * by the frontend, matching how summary-service.js's summarize action
 * is logged from material-summary.jsx rather than from the service
 * itself.
 */

/**
 * Loads this material's full chunk set and subject — same small,
 * per-service loader pattern quiz-service.js/notes-service.js/
 * flashcard-service.js/smart-study-service.js each already have.
 */
async function loadMaterialForVisual(userId, materialId) {
  const material = await getMaterial(userId, materialId)

  if (material.processing_status !== 'completed') {
    throw Object.assign(
      new Error('This material needs to finish processing before a visual can be generated.'),
      { status: 409 }
    )
  }

  const subject = material.subject_id ? await getSubject(userId, material.subject_id).catch(() => null) : null
  const chunks = await getAllMaterialChunks(material.id)

  return { material, subject, chunks }
}

/**
 * Validates one raw node from Gemini's parsed JSON. Never repairs a
 * malformed node (a missing id, an out-of-range group, etc.) — matching
 * every other validator in this app, a node either already satisfies the
 * shape or it's dropped.
 *
 * @param {any} n
 * @param {'compare_contrast'|string} visualType
 * @returns {{ id: string, label: string, description: string|null, group: string|null } | null}
 */
function validateNode(n, visualType) {
  if (!n || typeof n !== 'object') return null

  const id = typeof n.id === 'string' ? n.id.trim() : ''
  if (!id || id.length > VISUAL_NODE_ID_MAX_LENGTH) return null

  const label = typeof n.label === 'string' ? n.label.trim() : ''
  if (!label || label.length > VISUAL_NODE_LABEL_MAX_LENGTH) return null

  const description =
    typeof n.description === 'string' && n.description.trim() && n.description.length <= VISUAL_NODE_DESCRIPTION_MAX_LENGTH
      ? n.description.trim()
      : null

  // `group` only means something for compare_contrast — a value on any
  // other type is accepted (validated for shape) but simply unused by
  // the frontend's layout for that type, never rejected outright, since
  // that would throw away an otherwise-valid node over an irrelevant field.
  const group = isValidVisualNodeGroup(n.group) && n.group ? n.group : null
  if (visualType === 'compare_contrast' && !group) return null // load-bearing for this type's layout

  return { id, label, description, group }
}

/**
 * Validates one raw edge against the set of node ids that survived
 * validateNode() above — an edge referencing an id that doesn't exist
 * (dropped node, or a fabricated id Gemini never should have written)
 * is silently dropped, never repaired by inventing the missing node.
 *
 * @param {any} e
 * @param {Set<string>} nodeIds
 * @returns {{ from: string, to: string, label: string|null } | null}
 */
function validateEdge(e, nodeIds) {
  if (!e || typeof e !== 'object') return null
  const from = typeof e.from === 'string' ? e.from.trim() : ''
  const to = typeof e.to === 'string' ? e.to.trim() : ''
  if (!from || !to || !nodeIds.has(from) || !nodeIds.has(to)) return null

  const label = typeof e.label === 'string' && e.label.trim() && e.label.length <= VISUAL_EDGE_LABEL_MAX_LENGTH ? e.label.trim() : null

  return { from, to, label }
}

/**
 * Parses and validates the raw JSON text Gemini returns for a visual
 * request. Distinguishes three outcomes, matching Part 4/Part 3 of the
 * sprint brief:
 *   - a genuinely usable visual (>= VISUAL_MIN_NODES valid nodes)
 *   - an honest "this type doesn't fit this material" response (empty
 *     nodes, but a real explanation) — not an error, a valid answer
 *   - malformed-beyond-repair output — a hard 502, never a fabricated
 *     fallback diagram (per Part 3's explicit "do not fabricate a
 *     fallback diagram")
 *
 * @param {string} raw
 * @param {Array<{ excerptNumber: number }>} citations - the citable list from buildVisualPrompt
 * @param {'concept_map'|'flowchart'|'hierarchy'|'compare_contrast'} visualType
 * @returns {{ title: string, explanation: string, nodes: object[], edges: object[], citations: object[], unsupported: boolean }}
 * @throws {Error & { status: 502 }}
 */
export function parseVisualResponse(raw, citations, visualType) {
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  const explanation =
    typeof parsed.explanation === 'string' ? parsed.explanation.trim().slice(0, VISUAL_EXPLANATION_MAX_LENGTH) : ''

  const citableByNumber = new Map(citations.map((c) => [c.excerptNumber, c]))
  const excerptNumbers = Array.isArray(parsed.excerptNumbers) ? parsed.excerptNumbers : []
  const visualCitations = excerptNumbers
    .filter((n) => Number.isInteger(n) && citableByNumber.has(n))
    .map((n) => citableByNumber.get(n))

  // The model's own "this doesn't fit" response: empty nodes but a real
  // explanation. A clean, honest result — not an error (Part 4: "If the
  // AI cannot produce the requested type from the material: return a
  // clear explanation, do not invent facts").
  if (parsed.nodes.length === 0) {
    if (!explanation) {
      throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
        status: 502,
      })
    }
    return { title: '', explanation, nodes: [], edges: [], citations: [], unsupported: true }
  }

  const nodes = parsed.nodes
    .slice(0, VISUAL_MAX_NODES) // hard cap regardless of what Gemini sent
    .map((n) => validateNode(n, visualType))
    .filter(Boolean)

  // De-dupe by id (keep first) — a duplicate id would make edges
  // ambiguous and the frontend's layout keys unstable.
  const seenIds = new Set()
  const dedupedNodes = nodes.filter((n) => {
    if (seenIds.has(n.id)) return false
    seenIds.add(n.id)
    return true
  })

  if (dedupedNodes.length < VISUAL_MIN_NODES) {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  const nodeIds = new Set(dedupedNodes.map((n) => n.id))
  const edges =
    visualType === 'compare_contrast'
      ? [] // compare_contrast never uses edges — enforced here regardless of what Gemini sent, matching the prompt's own rule
      : parsed.edges
          .slice(0, VISUAL_MAX_EDGES)
          .map((e) => validateEdge(e, nodeIds))
          .filter(Boolean)

  const title = typeof parsed.title === 'string' ? parsed.title.trim().slice(0, VISUAL_TITLE_MAX_LENGTH) : ''

  if (!explanation) {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  return { title, explanation, nodes: dedupedNodes, edges, citations: visualCitations, unsupported: false }
}

/**
 * Generates one visual explanation for a material.
 *
 * @param {string} userId
 * @param {object} params
 * @param {string} params.materialId
 * @param {'concept_map'|'flowchart'|'hierarchy'|'compare_contrast'} params.visualType
 * @param {string|null} [params.topic] - a Rich Notes section heading, or omitted/null for "whole material"
 * @returns {Promise<{ visual: object, truncated: boolean }>}
 */
export async function generateVisual(userId, { materialId, visualType, topic }) {
  if (!isValidVisualType(visualType)) {
    throw Object.assign(new Error('Invalid visual type.'), { status: 400 })
  }
  if (!isValidVisualTopic(topic)) {
    throw Object.assign(new Error('topic must be a non-empty string, or omitted.'), { status: 400 })
  }

  const { material, subject, chunks } = await loadMaterialForVisual(userId, materialId)

  const { systemPrompt, userMessage, citations, truncated, hasContext } = buildVisualPrompt({
    materialName: material.original_filename,
    subjectName: subject?.name,
    chunks,
    visualType,
    topic: topic || null,
  })

  if (!hasContext) {
    // Mirrors quiz-service.js/notes-service.js/smart-study-service.js's
    // empty-context short-circuit: don't spend a Gemini call on a
    // material with no usable text.
    throw Object.assign(
      new Error('This material doesn\u2019t have enough extracted content to generate a visual from yet.'),
      { status: 422 }
    )
  }

  const raw = await generateOnce({ systemPrompt, userMessage, json: true })
  const visual = parseVisualResponse(raw, citations, visualType)

  // Citation enrichment (same pattern as quiz-service.js/smart-study-service.js):
  // attach a display filename to every cited excerpt. Everything here
  // already belongs to this one material.
  let materialsById = new Map()
  if (visual.citations.length > 0) {
    const materialIdsCited = new Set(visual.citations.map((c) => c.materialId))
    try {
      materialsById = await getMaterialsByIds(userId, [...materialIdsCited])
    } catch (err) {
      console.error('[visual-service] citation lookup failed, returning citations without filenames:', err.message)
    }
  }

  return {
    visual: {
      ...visual,
      type: visualType,
      citations: visual.citations.map((c) => ({
        ...c,
        materialName: materialsById.get(c.materialId)?.original_filename || null,
      })),
    },
    truncated,
  }
}
