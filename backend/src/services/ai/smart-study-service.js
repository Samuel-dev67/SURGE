import { getMaterial, getMaterialsByIds } from '../materials/materials-service.js'
import { getSubject } from '../subjects/subjects-service.js'
import { getAllMaterialChunks } from '../retrieval/retrieval-service.js'
import { getMaterialNotes } from './notes-service.js'
import { buildSmartStudyConceptPrompt, isValidExplanationMode } from './prompt-builder.js'
import { generateOnce } from './gemini-service.js'
import { validateQuestion } from './quiz-service.js'

/**
 * Smart Study (Sprint 8-12).
 *
 * The interactive tutor described by the PRD's Study Mode flow (select
 * source -> choose topic -> AI explanation -> example -> question ->
 * user answer -> feedback -> next concept). Per Phase 1 inspection (see
 * SPRINT_8-12_REPORT.md), this deliberately reuses rather than rebuilds:
 *   - explanation modes: prompt-builder.js's MODE_INSTRUCTIONS, the same
 *     four strings chat already uses (buildSystemPrompt)
 *   - retrieval/grounding: getAllMaterialChunks, the same full-document
 *     read path Notes/Quiz/Flashcards already use
 *   - the question format + validator: quiz-service.js's
 *     validateQuestion, unchanged
 *   - the topic list: existing Rich Notes section headings
 *     (notes-service.js's getMaterialNotes) — Smart Study does not
 *     generate or persist its own outline/topic table
 *   - citation shape/enrichment: the same { excerptNumber, materialId,
 *     subjectId, chunkIndex, similarity, materialName } shape every
 *     other AI generation service in this app already returns
 *
 * Nothing here is persisted mid-session — a concept step is generated on
 * demand and held in frontend state, the same "not persisted, no natural
 * existing column/table for it" reasoning quiz-service.js documents for
 * quiz attempts. Only the session's *completion* is logged, as one
 * study_activity row (see migration 0012), via the existing
 * POST /api/study/activity endpoint — this service does not log activity
 * itself, matching how quiz-service.js/flashcard-service.js don't either
 * (the frontend logs on reaching its own results/exit state).
 */

/**
 * Returns the topic list for a material's Smart Study session: the
 * headings of its saved Rich Notes sections, in document order, or an
 * empty array if no notes have been generated yet for this material.
 *
 * Deliberately not a new concept — reuses getMaterialNotes() as-is
 * rather than duplicating note-generation/storage logic (per the PRD's
 * "determine whether Study Mode can use notes as an additional source of
 * context... do not duplicate note-generation logic"). An empty topics
 * list is a normal, expected state (material has no notes yet), not an
 * error — the frontend falls back to a single "Study the whole material"
 * option in that case.
 *
 * @param {string} userId
 * @param {string} materialId
 * @returns {Promise<{ topics: string[] }>}
 */
export async function getSmartStudyTopics(userId, materialId) {
  const notes = await getMaterialNotes(userId, materialId) // 404s if material doesn't exist/isn't owned
  if (!notes) return { topics: [] }
  return { topics: notes.sections.map((s) => s.heading).filter(Boolean) }
}

/**
 * Loads this material's full chunk set and subject — same small,
 * per-service loader pattern quiz-service.js/notes-service.js/
 * flashcard-service.js each already have (not pulled into a shared
 * helper in this codebase; matching that existing convention rather than
 * introducing a new shared module for one more caller).
 */
async function loadMaterialForStudy(userId, materialId) {
  const material = await getMaterial(userId, materialId)

  if (material.processing_status !== 'completed') {
    throw Object.assign(
      new Error('This material needs to finish processing before Smart Study can start.'),
      { status: 409 }
    )
  }

  const subject = material.subject_id ? await getSubject(userId, material.subject_id).catch(() => null) : null
  const chunks = await getAllMaterialChunks(material.id)

  return { material, subject, chunks }
}

/**
 * Validates the raw JSON text Gemini returns for one Smart Study concept
 * step. Same non-fabrication contract as every other parse function in
 * this app: a piece that doesn't validate is dropped (here, that means
 * the question is dropped and delivered as null, not the whole concept
 * failing) rather than repaired by inventing a missing piece — except
 * `heading`/`explanation`, which are load-bearing for the concept to be
 * usable at all, so a missing one is a hard 502 (mirrors quiz/notes:
 * "zero valid [thing] is a hard error, not a fabricated success").
 *
 * The nested `question` reuses quiz-service.js's validateQuestion
 * unchanged — same shape, same citation cross-check against
 * `citableByNumber`.
 *
 * @param {string} raw
 * @param {Array<{ excerptNumber: number }>} citations - the citable list from buildSmartStudyConceptPrompt
 * @returns {{ heading: string, explanation: string, example: string|null, question: object|null, citations: object[] }}
 * @throws {Error & { status: 502 }}
 */
export function parseSmartStudyConceptResponse(raw, citations) {
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  if (!parsed || typeof parsed !== 'object') {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  const heading = typeof parsed.heading === 'string' ? parsed.heading.trim() : ''
  const explanation = typeof parsed.explanation === 'string' ? parsed.explanation.trim() : ''

  if (!heading || !explanation) {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  const example = typeof parsed.example === 'string' && parsed.example.trim() ? parsed.example.trim() : null

  const citableByNumber = new Map(citations.map((c) => [c.excerptNumber, c]))

  const question = validateQuestion(parsed.question, citableByNumber)

  const excerptNumbers = Array.isArray(parsed.excerptNumbers) ? parsed.excerptNumbers : []
  const conceptCitations = excerptNumbers
    .filter((n) => Number.isInteger(n) && citableByNumber.has(n))
    .map((n) => citableByNumber.get(n))

  return { heading, explanation, example, question, citations: conceptCitations }
}

/**
 * Generates one Smart Study concept step: an explanation (in the
 * requested explanation mode), an optional worked example, and one
 * interactive multiple-choice question — all grounded in the material
 * and, when `topic` is given, focused on that one Rich Notes heading.
 *
 * The student's answer to the returned question is validated
 * client-side against `question.correctAnswer`, the exact same pattern
 * quiz.jsx already uses for quiz attempts ("do not send the user's
 * answer back to Gemini just to calculate a score") — there is no
 * separate "submit answer" endpoint, by design.
 *
 * @param {string} userId
 * @param {object} params
 * @param {string} params.materialId
 * @param {string} params.mode - one of prompt-builder's EXPLANATION_MODES
 * @param {string|null} [params.topic] - an existing Rich Notes section heading, or omitted/null for "whole material"
 * @param {string[]} [params.coveredConcepts] - concept headings already delivered this session
 * @returns {Promise<{ concept: object, truncated: boolean }>}
 */
export async function generateSmartStudyConcept(userId, { materialId, mode, topic, coveredConcepts }) {
  if (!isValidExplanationMode(mode)) {
    throw Object.assign(new Error('Invalid explanation mode.'), { status: 400 })
  }

  const { material, subject, chunks } = await loadMaterialForStudy(userId, materialId)

  const { systemPrompt, userMessage, citations, truncated, hasContext } = buildSmartStudyConceptPrompt({
    materialName: material.original_filename,
    subjectName: subject?.name,
    chunks,
    mode,
    topic: topic || null,
    coveredConcepts: coveredConcepts || [],
  })

  if (!hasContext) {
    // Mirrors quiz-service.js/notes-service.js's empty-context
    // short-circuit: don't spend a Gemini call on a material with no
    // usable text.
    throw Object.assign(
      new Error('This material doesn\u2019t have enough extracted content to start Smart Study yet.'),
      { status: 422 }
    )
  }

  const raw = await generateOnce({ systemPrompt, userMessage, json: true })
  const concept = parseSmartStudyConceptResponse(raw, citations)

  if (!concept.question) {
    // A concept without a usable interactive question doesn't satisfy
    // the PRD's explain -> example -> question flow — same "zero valid
    // [thing] is a hard error" convention as quiz/notes, applied here to
    // the one question this endpoint returns rather than a list of them.
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  // Citation enrichment (same pattern as quiz-service.js/notes-service.js):
  // attach a display filename to every cited excerpt, across both the
  // concept-level citations and the question's own citations. Everything
  // here already belongs to this one material.
  const materialIdsCited = new Set()
  for (const c of concept.citations) materialIdsCited.add(c.materialId)
  for (const c of concept.question.citations) materialIdsCited.add(c.materialId)

  let materialsById = new Map()
  if (materialIdsCited.size > 0) {
    try {
      materialsById = await getMaterialsByIds(userId, [...materialIdsCited])
    } catch (err) {
      console.error('[smart-study-service] citation lookup failed, returning citations without filenames:', err.message)
    }
  }

  const enrich = (c) => ({ ...c, materialName: materialsById.get(c.materialId)?.original_filename || null })

  return {
    concept: {
      ...concept,
      citations: concept.citations.map(enrich),
      question: { ...concept.question, citations: concept.question.citations.map(enrich) },
    },
    truncated,
  }
}
