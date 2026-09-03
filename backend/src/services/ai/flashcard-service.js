import { getMaterial, getMaterialsByIds } from '../materials/materials-service.js'
import { getSubject } from '../subjects/subjects-service.js'
import { getAllMaterialChunks } from '../retrieval/retrieval-service.js'
import { buildFlashcardPrompt } from './prompt-builder.js'
import { generateOnce } from './gemini-service.js'

/**
 * Validates one flashcard object from Gemini's raw parsed flashcard JSON
 * and returns a clean, client-safe flashcard — or null if it's malformed
 * beyond repair. Never "fixes" a flashcard by inventing a missing piece
 * (an empty question, a missing answer, etc.) — a flashcard either
 * already satisfies the shape or it's dropped, same non-fabrication
 * guarantee as quiz-service.js's validateQuestion.
 *
 * Citations are NOT trusted from the model as-is: `excerptNumbers` is
 * cross-checked against `citableByNumber` (built server-side from the
 * chunks actually included in the prompt — see prompt-builder.js's
 * buildContextBlock) and any number that doesn't correspond to a real
 * included excerpt is silently dropped from that flashcard's citations,
 * never surfaced.
 *
 * @param {any} c - one raw entry from parsed.flashcards
 * @param {Map<number, object>} citableByNumber
 * @returns {{ question: string, answer: string, citations: object[] } | null}
 */
function validateFlashcard(c, citableByNumber) {
  if (!c || typeof c !== 'object') return null

  const question = typeof c.question === 'string' ? c.question.trim() : ''
  if (!question) return null

  const answer = typeof c.answer === 'string' ? c.answer.trim() : ''
  if (!answer) return null

  const excerptNumbers = Array.isArray(c.excerptNumbers) ? c.excerptNumbers : []
  const citations = excerptNumbers
    .filter((n) => Number.isInteger(n) && citableByNumber.has(n))
    .map((n) => citableByNumber.get(n))

  return { question, answer, citations }
}

/**
 * Parses and validates the raw JSON text Gemini returns for a flashcard
 * request, against the requested flashcard count. Split out from
 * generateFlashcards() (same reasoning as quiz-service.js's
 * parseQuizResponse) so this branching logic is unit-testable without a
 * live Gemini/Supabase connection.
 *
 * A deck is returned as long as at least one flashcard survives
 * validation — this drops bad cards rather than failing the whole
 * request over one malformed entry, but a response with zero valid
 * flashcards is a hard 502, not an empty deck presented as success.
 *
 * @param {string} raw
 * @param {Array<{ excerptNumber: number }>} citations - the citable list from buildFlashcardPrompt
 * @param {number} flashcardCount - the originally requested count, used to cap runaway output
 * @returns {{ flashcards: object[] }}
 * @throws {Error & { status: 502 }}
 */
export function parseFlashcardResponse(raw, citations, flashcardCount) {
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  if (!parsed || !Array.isArray(parsed.flashcards)) {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  const citableByNumber = new Map(citations.map((c) => [c.excerptNumber, c]))

  const flashcards = parsed.flashcards
    .slice(0, flashcardCount) // hard cap — never return more than what was requested, regardless of what Gemini sent
    .map((c) => validateFlashcard(c, citableByNumber))
    .filter(Boolean)

  if (flashcards.length === 0) {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  return { flashcards }
}

/**
 * Flashcard Generator (Sprint 8-5).
 *
 * Orchestrates: verify ownership -> load this material's full chunk set
 * (document order, reusing getAllMaterialChunks — not similarity search,
 * same reasoning as Summary and Quiz: a flashcard deck has no query to
 * rank chunks against) -> build a flashcard-specific prompt
 * (prompt-builder.js) -> one-shot Gemini call (gemini-service.js) ->
 * parse + validate the JSON response, per-flashcard -> attach citation
 * metadata derived only from chunks actually sent to Gemini.
 *
 * Not persisted — same reasoning as Summary and Quiz: generated on
 * demand, studied client-side, no natural existing column/table for it
 * and no product requirement yet that needs one.
 *
 * @param {string} userId
 * @param {object} params
 * @param {string} params.materialId
 * @param {number} params.flashcardCount
 * @returns {Promise<{ flashcards: object[], truncated: boolean, material: object }>}
 */
export async function generateFlashcards(userId, { materialId, flashcardCount }) {
  // Ownership + existence check — throws 404 if the material doesn't
  // exist or doesn't belong to this user. Nothing below trusts
  // materialId beyond this point.
  const material = await getMaterial(userId, materialId)

  if (material.processing_status !== 'completed') {
    throw Object.assign(
      new Error('This material needs to finish processing before flashcards can be generated.'),
      { status: 409 }
    )
  }

  const subject = material.subject_id
    ? await getSubject(userId, material.subject_id).catch(() => null)
    : null

  const chunks = await getAllMaterialChunks(material.id)

  const { systemPrompt, userMessage, citations, truncated, hasContext } = buildFlashcardPrompt({
    materialName: material.original_filename,
    subjectName: subject?.name,
    chunks,
    flashcardCount,
  })

  if (!hasContext) {
    // Mirrors quiz-service.js's/summary-service.js's empty-context
    // short-circuit: don't spend a Gemini call on a material with no
    // usable text. A clear insufficient-content response, not a generic
    // deck from general knowledge.
    throw Object.assign(
      new Error('This material doesn\u2019t have enough extracted content to generate flashcards from yet.'),
      { status: 422 }
    )
  }

  const raw = await generateOnce({ systemPrompt, userMessage, json: true })
  const { flashcards } = parseFlashcardResponse(raw, citations, flashcardCount)

  // Citation enrichment (same pattern as quiz-service.js/summary-service.js):
  // attach a display filename to each cited excerpt. All citations here
  // already belong to this one material.
  const materialIdsCited = new Set()
  for (const c of flashcards) for (const cit of c.citations) materialIdsCited.add(cit.materialId)

  let materialsById = new Map()
  if (materialIdsCited.size > 0) {
    try {
      materialsById = await getMaterialsByIds(userId, [...materialIdsCited])
    } catch (err) {
      console.error('[flashcard-service] citation lookup failed, returning citations without filenames:', err.message)
    }
  }

  const enrichedFlashcards = flashcards.map((c) => ({
    ...c,
    citations: c.citations.map((cit) => ({
      ...cit,
      materialName: materialsById.get(cit.materialId)?.original_filename || null,
    })),
  }))

  return { flashcards: enrichedFlashcards, truncated, material }
}
