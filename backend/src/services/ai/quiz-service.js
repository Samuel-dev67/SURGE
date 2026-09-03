import { getMaterial, getMaterialsByIds } from '../materials/materials-service.js'
import { getSubject } from '../subjects/subjects-service.js'
import { getAllMaterialChunks } from '../retrieval/retrieval-service.js'
import { buildQuizPrompt } from './prompt-builder.js'
import { generateOnce } from './gemini-service.js'
import { QUIZ_SUPPORTED_QUESTION_TYPES } from '../../utils/validators.js'

/**
 * Validates one question object from Gemini's raw parsed quiz JSON and
 * returns a clean, client-safe question — or null if it's malformed
 * beyond repair. Never "fixes" a question by inventing a missing piece
 * (a missing correctAnswer, an empty option, etc.) — a question either
 * already satisfies the shape or it's dropped, per the sprint brief's
 * "do not silently fabricate or repair missing answers."
 *
 * Citations are NOT trusted from the model as-is: `excerptNumbers` is
 * cross-checked against `citableByNumber` (built server-side from the
 * chunks actually included in the prompt — see prompt-builder.js's
 * buildContextBlock) and any number that doesn't correspond to a real
 * included excerpt is silently dropped from that question's citations,
 * never surfaced. This is the same non-fabrication guarantee
 * summary-service.js relies on, applied per-question instead of once for
 * the whole response.
 *
 * @param {any} q - one raw entry from parsed.questions
 * @param {Map<number, object>} citableByNumber
 * @returns {{ type: string, question: string, options: string[], correctAnswer: number, explanation: string, citations: object[] } | null}
 */
// Sprint 8-12: exported (was module-private) so Smart Study's interactive
// question — same multiple_choice shape, same non-fabrication contract —
// can reuse this exact validator instead of a second, parallel one. See
// smart-study-service.js.
export function validateQuestion(q, citableByNumber) {
  if (!q || typeof q !== 'object') return null
  if (q.type !== 'multiple_choice') return null // only supported type this sprint

  const question = typeof q.question === 'string' ? q.question.trim() : ''
  if (!question) return null

  const options = Array.isArray(q.options) ? q.options.filter((o) => typeof o === 'string' && o.trim()) : []
  if (options.length < 2) return null // a "multiple choice" question needs at least 2 real options

  const correctAnswer = q.correctAnswer
  if (!Number.isInteger(correctAnswer) || correctAnswer < 0 || correctAnswer >= options.length) return null

  const explanation = typeof q.explanation === 'string' ? q.explanation.trim() : ''
  if (!explanation) return null

  const excerptNumbers = Array.isArray(q.excerptNumbers) ? q.excerptNumbers : []
  const citations = excerptNumbers
    .filter((n) => Number.isInteger(n) && citableByNumber.has(n))
    .map((n) => citableByNumber.get(n))

  return {
    type: 'multiple_choice',
    question,
    options: options.map((o) => o.trim()),
    correctAnswer,
    explanation,
    citations,
  }
}

/**
 * Parses and validates the raw JSON text Gemini returns for a quiz
 * request, against the requested question count. Split out from
 * generateQuiz() (same reasoning as summary-service.js's
 * parseSummaryResponse) so this branching logic is unit-testable without
 * a live Gemini/Supabase connection.
 *
 * A quiz is returned as long as at least one question survives
 * validation — matching "do not silently fabricate or repair," this
 * drops bad questions rather than failing the whole request over one
 * malformed entry, but a response with zero valid questions is a hard
 * 502, not an empty quiz presented as success.
 *
 * @param {string} raw
 * @param {Array<{ excerptNumber: number }>} citations - the citable list from buildQuizPrompt
 * @param {number} questionCount - the originally requested count, used to cap runaway output
 * @returns {{ questions: object[] }}
 * @throws {Error & { status: 502 }}
 */
export function parseQuizResponse(raw, citations, questionCount) {
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  if (!parsed || !Array.isArray(parsed.questions)) {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  const citableByNumber = new Map(citations.map((c) => [c.excerptNumber, c]))

  const questions = parsed.questions
    .slice(0, questionCount) // hard cap — never return more than what was requested, regardless of what Gemini sent
    .map((q) => validateQuestion(q, citableByNumber))
    .filter(Boolean)

  if (questions.length === 0) {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  return { questions }
}

/**
 * Quiz Generator (Sprint 8-4).
 *
 * Orchestrates: verify ownership -> load this material's full chunk set
 * (document order, reusing Sprint 8-3's getAllMaterialChunks — not
 * similarity search, for the same reason Summary doesn't use it: a quiz
 * has no query to rank chunks against) -> build a quiz-specific prompt
 * (prompt-builder.js) -> one-shot Gemini call (gemini-service.js) ->
 * parse + validate the JSON response, per-question -> attach citation
 * metadata derived only from chunks actually sent to Gemini.
 *
 * Not persisted — same reasoning as Sprint 8-3's summaries: generated on
 * demand, scored client-side, no natural existing column/table for it
 * and no product requirement yet that needs one. See
 * SPRINT_8-4_REPORT.md "Known Limitations".
 *
 * @param {string} userId
 * @param {object} params
 * @param {string} params.materialId
 * @param {number} params.questionCount
 * @param {'easy'|'medium'|'hard'} params.difficulty
 * @param {string[]} params.questionTypes
 * @returns {Promise<{ questions: object[], truncated: boolean, material: object }>}
 */
export async function generateQuiz(userId, { materialId, questionCount, difficulty, questionTypes }) {
  // Ownership + existence check — throws 404 if the material doesn't
  // exist or doesn't belong to this user. Nothing below trusts
  // materialId beyond this point.
  const material = await getMaterial(userId, materialId)

  if (material.processing_status !== 'completed') {
    throw Object.assign(
      new Error('This material needs to finish processing before a quiz can be generated.'),
      { status: 409 }
    )
  }

  const subject = material.subject_id
    ? await getSubject(userId, material.subject_id).catch(() => null)
    : null

  const chunks = await getAllMaterialChunks(material.id)

  const { systemPrompt, userMessage, citations, truncated, hasContext } = buildQuizPrompt({
    materialName: material.original_filename,
    subjectName: subject?.name,
    chunks,
    questionCount,
    difficulty,
    questionTypes: questionTypes.filter((t) => QUIZ_SUPPORTED_QUESTION_TYPES.includes(t)).length
      ? questionTypes
      : QUIZ_SUPPORTED_QUESTION_TYPES,
  })

  if (!hasContext) {
    // Mirrors summary-service.js's empty-context short-circuit: don't
    // spend a Gemini call on a material with no usable text. A clear
    // insufficient-content response, not a generic quiz from general
    // knowledge.
    throw Object.assign(
      new Error('This material doesn\u2019t have enough extracted content to generate a quiz from yet.'),
      { status: 422 }
    )
  }

  const raw = await generateOnce({ systemPrompt, userMessage, json: true })
  const { questions } = parseQuizResponse(raw, citations, questionCount)

  // Citation enrichment (same pattern as summary-service.js): attach a
  // display filename to each cited excerpt. All citations here already
  // belong to this one material.
  const materialIdsCited = new Set()
  for (const q of questions) for (const c of q.citations) materialIdsCited.add(c.materialId)

  let materialsById = new Map()
  if (materialIdsCited.size > 0) {
    try {
      materialsById = await getMaterialsByIds(userId, [...materialIdsCited])
    } catch (err) {
      console.error('[quiz-service] citation lookup failed, returning citations without filenames:', err.message)
    }
  }

  const enrichedQuestions = questions.map((q) => ({
    ...q,
    citations: q.citations.map((c) => ({
      ...c,
      materialName: materialsById.get(c.materialId)?.original_filename || null,
    })),
  }))

  return { questions: enrichedQuestions, truncated, material }
}
