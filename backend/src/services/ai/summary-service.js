import { getMaterial, getMaterialsByIds } from '../materials/materials-service.js'
import { getSubject } from '../subjects/subjects-service.js'
import { getAllMaterialChunks } from '../retrieval/retrieval-service.js'
import { buildSummaryPrompt } from './prompt-builder.js'
import { generateOnce } from './gemini-service.js'

/**
 * Parses and validates the raw JSON text Gemini returns for a summary
 * request. Pulled out as its own function so it can be unit-tested
 * without needing a live Gemini/Supabase connection — this is the one
 * piece of generateMaterialSummary() with real branching logic that
 * doesn't touch the network or DB.
 *
 * @param {string} raw
 * @returns {{ summary: string, keyTakeaways: string[] }}
 * @throws {Error & { status: 502 }} if `raw` isn't valid JSON, or doesn't
 *   contain a non-empty `summary` string.
 */
export function parseSummaryResponse(raw) {
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  const summary = typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary.trim() : null
  const keyTakeaways = Array.isArray(parsed.keyTakeaways)
    ? parsed.keyTakeaways.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim())
    : []

  if (!summary) {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  return { summary, keyTakeaways }
}

/**
 * Material Summary / Key Takeaways (Sprint 8-3).
 *
 * Orchestrates: verify ownership -> load this material's full chunk set
 * (document order, not similarity-ranked) -> build a summary-specific
 * prompt (prompt-builder.js) -> one-shot Gemini call (gemini-service.js)
 * -> parse + validate the JSON response -> attach citation metadata in
 * the same shape conversation-service.js already uses for chat.
 *
 * Deliberately generated on demand, not persisted — see
 * SPRINT_8-3_REPORT.md "Known Limitations" for why (no natural existing
 * column to hold it, and adding one wasn't necessary for this sprint's
 * scope).
 *
 * @param {string} userId
 * @param {string} materialId
 * @returns {Promise<{ summary: string, keyTakeaways: string[], citations: Array<object>, truncated: boolean, material: object }>}
 */
export async function generateMaterialSummary(userId, materialId) {
  // Ownership + existence check — throws 404 if the material doesn't
  // exist or doesn't belong to this user. Nothing below trusts
  // materialId beyond this point; it's only ever used as this already-
  // verified material's own id.
  const material = await getMaterial(userId, materialId)

  if (material.processing_status !== 'completed') {
    throw Object.assign(
      new Error('This material needs to finish processing before it can be summarized.'),
      { status: 409 }
    )
  }

  const subject = material.subject_id
    ? await getSubject(userId, material.subject_id).catch(() => null)
    : null

  const chunks = await getAllMaterialChunks(material.id)

  const { systemPrompt, userMessage, citations, truncated, hasContext } = buildSummaryPrompt({
    materialName: material.original_filename,
    subjectName: subject?.name,
    chunks,
  })

  if (!hasContext) {
    // Mirrors the no-context branch of the prompt itself — short-circuits
    // before spending a Gemini call on a material with nothing to
    // summarize (e.g. extraction/chunking produced no usable text).
    return {
      summary: '# Summary\nNot enough material content is available to generate a summary yet.',
      keyTakeaways: [],
      citations: [],
      truncated: false,
      material,
    }
  }

  const raw = await generateOnce({ systemPrompt, userMessage, json: true })
  const { summary, keyTakeaways } = parseSummaryResponse(raw)

  // Citations (same enrichment pattern as conversation-service.js's
  // sendMessage): attach a display filename to each cited excerpt. Since
  // every chunk here already belongs to this one material, this is a
  // single-material lookup rather than a batch across many — still uses
  // the shared getMaterialsByIds() rather than a bespoke query, and stays
  // ownership-scoped to userId like every other read in this flow.
  let sourcedCitations = []
  if (citations.length > 0) {
    try {
      const materials = await getMaterialsByIds(userId, citations.map((c) => c.materialId))
      sourcedCitations = citations.map((c) => ({
        ...c,
        materialName: materials.get(c.materialId)?.original_filename || null,
      }))
    } catch (err) {
      console.error('[summary-service] citation lookup failed, returning citations without filenames:', err.message)
      sourcedCitations = citations.map((c) => ({ ...c, materialName: null }))
    }
  }

  return { summary, keyTakeaways, citations: sourcedCitations, truncated, material }
}
