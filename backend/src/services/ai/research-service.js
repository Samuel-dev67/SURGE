import { getSubject } from '../subjects/subjects-service.js'
import { searchRelevantChunks } from '../retrieval/retrieval-service.js'
import { getMaterialsByIds } from '../materials/materials-service.js'
import { searchWeb, MAX_WEB_SEARCH_RESULTS } from '../search/web-search-service.js'
import { buildResearchPrompt } from './prompt-builder.js'
import { generateOnce } from './gemini-service.js'
import { isValidResearchQuery, isValidResearchSubjectId } from '../../utils/validators.js'

/**
 * Web Research (Sprint 8-16).
 *
 * Optional capability, deliberately separate from the multi-turn Chat
 * pipeline (conversation-service.js) rather than bolted onto it — see
 * Part 10/Part 17 of the sprint brief and SPRINT_HISTORY.md's Sprint
 * 8-16 entry for the reasoning: citation shape (web sources vs. study
 * excerpts) and generation shape (one-shot JSON vs. streamed chat text)
 * both differ enough from existing chat turns that reusing
 * chat_conversations/chat_messages would mean bending that schema to fit
 * a genuinely different feature, not reusing it. Per Part 17, results
 * are request-scoped (not persisted) — no new table, no migration.
 *
 * Orchestration (Part 5):
 *   validate query -> optional material retrieval (best-effort) ->
 *   web search (one call) -> build grounded prompt -> one Gemini call ->
 *   validate/cross-check citations -> return.
 *
 * One user request normally costs exactly one search operation and one
 * Gemini generation (Part 11) — the empty-results short-circuit below is
 * the only case that skips the Gemini call entirely, and it does so
 * specifically to avoid Part 15's "do not fabricate an answer based on
 * nonexistent web research."
 */

const ANSWER_MAX_LENGTH = 6000

/**
 * Parses and validates Gemini's JSON response for one research turn.
 * Same "never repair, only drop" convention as visual-service.js's
 * parseVisualResponse — a malformed shape is a hard 502, never a
 * fabricated fallback answer.
 *
 * @param {string} raw
 * @param {Array<{ excerptNumber: number }>} materialCitable
 * @param {Array<{ sourceIndex: number }>} webCitable
 * @returns {{ answer: string, materialCitations: object[], webCitations: object[] }}
 */
export function parseResearchResponse(raw, materialCitable, webCitable) {
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  if (!parsed || typeof parsed !== 'object' || typeof parsed.answer !== 'string' || !parsed.answer.trim()) {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  const answer = parsed.answer.trim().slice(0, ANSWER_MAX_LENGTH)

  // Cross-check every cited index against what was actually sent to
  // Gemini (Part 7) — an index Gemini invents, or one that refers to an
  // excerpt/source that got cut for budget reasons, is silently dropped
  // rather than trusted. Never invent the missing entry to "complete" it.
  const materialByNumber = new Map(materialCitable.map((c) => [c.excerptNumber, c]))
  const materialExcerptNumbers = Array.isArray(parsed.materialExcerptNumbers) ? parsed.materialExcerptNumbers : []
  const materialCitations = materialExcerptNumbers
    .filter((n) => Number.isInteger(n) && materialByNumber.has(n))
    .map((n) => materialByNumber.get(n))

  const webByIndex = new Map(webCitable.map((c) => [c.sourceIndex, c]))
  const webSourceIndexes = Array.isArray(parsed.webSourceIndexes) ? parsed.webSourceIndexes : []
  const webCitations = webSourceIndexes
    .filter((n) => Number.isInteger(n) && webByIndex.has(n))
    .map((n) => webByIndex.get(n))

  return { answer, materialCitations, webCitations }
}

/**
 * Generates one grounded research answer.
 *
 * @param {string} userId
 * @param {object} params
 * @param {string} params.query - the student's research question
 * @param {string} [params.subjectId] - optional; when present, the student's own material for this subject is
 *   retrieved (best-effort, exactly like conversation-service.js's chat retrieval) and offered to the model
 *   alongside web sources (Part 16's "Material + Web mode"). Omitted entirely means web-only research.
 * @returns {Promise<{ answer: string|null, noSourcesFound: boolean, materialCitations: object[], webSources: object[], truncated: boolean }>}
 *   `answer` is null only when `noSourcesFound` is true (Part 15) — no Gemini call is made in that case.
 */
export async function generateResearchAnswer(userId, { query, subjectId }) {
  if (!isValidResearchQuery(query)) {
    throw Object.assign(new Error('A research question is required (max 2000 characters).'), { status: 400 })
  }
  if (!isValidResearchSubjectId(subjectId)) {
    throw Object.assign(new Error('subjectId must be a non-empty string, or omitted.'), { status: 400 })
  }

  let subject = null
  if (subjectId) {
    // Ownership check first, same convention as every other
    // subject-scoped entry point in this app (createConversation, etc.)
    // — throws 404 for a subject that doesn't exist or isn't owned by
    // this user.
    subject = await getSubject(userId, subjectId)
  }

  // Material grounding is optional and best-effort — isolated in its own
  // try/catch so a retrieval failure never breaks web research, exactly
  // like conversation-service.js's sendMessage() treats chat retrieval.
  // The student still gets a normal (material-ungrounded) research
  // answer rather than an error.
  let materialChunks = []
  if (subjectId) {
    try {
      materialChunks = await searchRelevantChunks({ userId, subjectId, query })
    } catch (err) {
      console.error('[research-service] retrieval failed, continuing without material context:', err.message)
      materialChunks = []
    }
  }

  // The one search operation for this request (Part 11). Not wrapped in
  // a swallow-and-continue try/catch like material retrieval above —
  // web search is this endpoint's whole purpose, so a provider failure
  // (missing key, timeout, upstream error) must surface as a real error
  // the frontend can show (Part 15's explicit error copy), not silently
  // degrade to an ungrounded answer.
  const webResults = await searchWeb(query, { limit: MAX_WEB_SEARCH_RESULTS })

  if (webResults.length === 0) {
    // Part 15: "If no useful sources are found... Do NOT fabricate an
    // answer based on nonexistent web research." No Gemini call here —
    // there is nothing for it to ground an answer in.
    return {
      answer: null,
      noSourcesFound: true,
      materialCitations: [],
      webSources: [],
      truncated: false,
    }
  }

  const {
    systemPrompt,
    userMessage,
    materialCitable,
    webCitable,
    truncated,
  } = buildResearchPrompt({
    query,
    subjectName: subject?.name,
    materialChunks,
    webResults,
  })

  const raw = await generateOnce({ systemPrompt, userMessage, json: true })
  const { answer, materialCitations, webCitations } = parseResearchResponse(raw, materialCitable, webCitable)

  // Citation enrichment (same pattern as conversation-service.js/
  // visual-service.js): attach a display filename to every cited
  // material excerpt. Isolated in its own try/catch for the same reason
  // — a lookup failure must never invalidate an otherwise-successful
  // answer.
  let materialsById = new Map()
  if (materialCitations.length > 0) {
    try {
      materialsById = await getMaterialsByIds(userId, materialCitations.map((c) => c.materialId))
    } catch (err) {
      console.error('[research-service] material citation lookup failed, returning citations without filenames:', err.message)
    }
  }

  return {
    answer,
    noSourcesFound: false,
    materialCitations: materialCitations.map((c) => ({
      ...c,
      materialName: materialsById.get(c.materialId)?.original_filename || null,
    })),
    // webCitations already carries exactly the display fields the
    // frontend's Source Panel needs (title, url, domain) — see
    // buildResearchPrompt's webCitable shape. Renamed to `webSources`
    // on the response for clarity to API consumers, matching the
    // sprint brief's Part 14 naming.
    webSources: webCitations,
    truncated,
  }
}
