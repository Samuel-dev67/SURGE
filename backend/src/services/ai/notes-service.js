import { supabaseAdmin } from '../../db/supabase-client.js'
import { getMaterial, getMaterialsByIds } from '../materials/materials-service.js'
import { getSubject } from '../subjects/subjects-service.js'
import { getAllMaterialChunks } from '../retrieval/retrieval-service.js'
import { buildNotesPrompt, buildNotesSectionPrompt } from './prompt-builder.js'
import { generateOnce } from './gemini-service.js'
import { NOTES_MAX_SECTIONS, NOTES_MAX_BLOCKS_PER_SECTION } from '../../utils/validators.js'

const NOTES_BLOCK_TYPES = ['paragraph', 'bullets', 'numbered', 'key_terms', 'table', 'equation', 'example']

/**
 * Validates one raw content block from Gemini's parsed notes JSON.
 * Same non-fabrication contract as quiz-service.js's validateQuestion /
 * flashcard-service.js's validateFlashcard: a block is either dropped
 * whole or kept as-is, never "repaired" by inventing a missing piece.
 *
 * @param {any} b
 * @returns {object|null}
 */
function validateBlock(b) {
  if (!b || typeof b !== 'object' || !NOTES_BLOCK_TYPES.includes(b.type)) return null

  switch (b.type) {
    case 'paragraph':
    case 'example': {
      const text = typeof b.text === 'string' ? b.text.trim() : ''
      return text ? { type: b.type, text } : null
    }
    case 'equation': {
      const text = typeof b.text === 'string' ? b.text.trim() : ''
      if (!text) return null
      const caption = typeof b.caption === 'string' && b.caption.trim() ? b.caption.trim() : null
      return { type: 'equation', text, caption }
    }
    case 'bullets':
    case 'numbered': {
      const items = Array.isArray(b.items) ? b.items.filter((i) => typeof i === 'string' && i.trim()).map((i) => i.trim()) : []
      return items.length > 0 ? { type: b.type, items } : null
    }
    case 'key_terms': {
      const items = Array.isArray(b.items)
        ? b.items
            .filter((i) => i && typeof i.term === 'string' && i.term.trim() && typeof i.definition === 'string' && i.definition.trim())
            .map((i) => ({ term: i.term.trim(), definition: i.definition.trim() }))
        : []
      return items.length > 0 ? { type: 'key_terms', items } : null
    }
    case 'table': {
      const headers = Array.isArray(b.headers) ? b.headers.filter((h) => typeof h === 'string').map((h) => h.trim()) : []
      const rows = Array.isArray(b.rows)
        ? b.rows
            .filter((r) => Array.isArray(r))
            .map((r) => r.filter((c) => typeof c === 'string').map((c) => c.trim()))
        : []
      return headers.length > 0 && rows.length > 0 ? { type: 'table', headers, rows } : null
    }
    default:
      return null
  }
}

/**
 * Validates one raw section object. Citations are cross-checked against
 * `citableByNumber` — built server-side from the chunks actually included
 * in the prompt — exactly like quiz/flashcard `excerptNumbers` handling;
 * any number that doesn't correspond to a real included excerpt is
 * silently dropped, never surfaced.
 *
 * @param {any} s
 * @param {Map<number, object>} citableByNumber
 * @returns {object|null}
 */
function validateSection(s, citableByNumber) {
  if (!s || typeof s !== 'object') return null
  const heading = typeof s.heading === 'string' ? s.heading.trim() : ''
  if (!heading) return null
  const level = s.level === 2 ? 2 : 1 // anything not explicitly 2 defaults to a top-level heading

  const blocks = Array.isArray(s.blocks)
    ? s.blocks.slice(0, NOTES_MAX_BLOCKS_PER_SECTION).map(validateBlock).filter(Boolean)
    : []
  if (blocks.length === 0) return null // a heading with nothing under it isn't a usable section

  const excerptNumbers = Array.isArray(s.excerptNumbers) ? s.excerptNumbers : []
  const citations = excerptNumbers
    .filter((n) => Number.isInteger(n) && citableByNumber.has(n))
    .map((n) => citableByNumber.get(n))

  return { id: cryptoRandomId(), heading, level, blocks, citations }
}

// Section ids are only ever used client-side (regenerate-this-section,
// delete-this-section, drag targets) — they don't need to be
// cryptographically unique across the whole app, just unique within one
// notes document. `crypto.randomUUID()` is available in Node 20+ without
// an extra dependency.
function cryptoRandomId() {
  return globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `sec_${Date.now()}_${Math.random().toString(36).slice(2)}`
}

/**
 * Parses and validates the raw JSON text Gemini returns for a full notes
 * generation request. Split out from generateMaterialNotes() (same
 * reasoning as summary-service.js's parseSummaryResponse) so this
 * branching logic is unit-testable without a live Gemini/Supabase
 * connection.
 *
 * A document is returned as long as at least one section survives
 * validation — this drops bad sections rather than failing the whole
 * request over one malformed entry (same convention as
 * flashcard-service.js's parseFlashcardResponse), but zero valid
 * sections is a hard 502, not an empty document presented as success.
 *
 * @param {string} raw
 * @param {Array<{ excerptNumber: number }>} citations - the citable list from buildNotesPrompt
 * @returns {{ title: string, sections: object[] }}
 * @throws {Error & { status: 502 }}
 */
export function parseNotesResponse(raw, citations) {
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

  const title = typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'Untitled Notes'
  const citableByNumber = new Map(citations.map((c) => [c.excerptNumber, c]))

  const sections = Array.isArray(parsed.sections)
    ? parsed.sections
        .slice(0, NOTES_MAX_SECTIONS)
        .map((s) => validateSection(s, citableByNumber))
        .filter(Boolean)
    : []

  if (sections.length === 0) {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), {
      status: 502,
    })
  }

  return { title, sections }
}

/**
 * Attaches a display filename to every citation across every section —
 * same enrichment pattern as summary-service.js/quiz-service.js/
 * flashcard-service.js. All citations here already belong to this one
 * material, so this is a single-material lookup rather than a batch
 * across many, same as summary-service.js.
 */
async function enrichSectionCitations(userId, sections) {
  const materialIds = new Set()
  for (const s of sections) for (const c of s.citations) materialIds.add(c.materialId)
  if (materialIds.size === 0) return sections

  let materialsById = new Map()
  try {
    materialsById = await getMaterialsByIds(userId, [...materialIds])
  } catch (err) {
    console.error('[notes-service] citation lookup failed, returning citations without filenames:', err.message)
  }

  return sections.map((s) => ({
    ...s,
    citations: s.citations.map((c) => ({ ...c, materialName: materialsById.get(c.materialId)?.original_filename || null })),
  }))
}

/**
 * Loads this material's full chunk set and this material's subject in
 * the same shape every other AI generation service in this app already
 * does (see summary-service.js/quiz-service.js/flashcard-service.js) —
 * pulled out here since notes has three call sites (generate, regenerate
 * section) that all need it identically.
 */
async function loadMaterialForGeneration(userId, materialId, actionLabel) {
  const material = await getMaterial(userId, materialId)

  if (material.processing_status !== 'completed') {
    throw Object.assign(new Error(`This material needs to finish processing before ${actionLabel}.`), { status: 409 })
  }

  const subject = material.subject_id ? await getSubject(userId, material.subject_id).catch(() => null) : null
  const chunks = await getAllMaterialChunks(material.id)

  return { material, subject, chunks }
}

/**
 * Rich Notes generation (Sprint 8-11).
 *
 * Orchestrates: verify ownership -> load this material's full chunk set
 * -> build the notes prompt -> one-shot Gemini call -> parse/validate ->
 * enrich citations -> persist as this user's saved notes for this
 * material (upsert on (user_id, material_id), so generating again
 * replaces the previous draft/version rather than creating a second
 * document — matching the sprint brief's single-document-per-material
 * model). Persisting on generate (not only on explicit Save) is what
 * lets "refresh/reload preserves saved notes" hold immediately after a
 * first generation, before the student has made any edits of their own.
 *
 * @param {string} userId
 * @param {string} materialId
 * @returns {Promise<{ notes: object }>}
 */
export async function generateMaterialNotes(userId, materialId) {
  const { material, subject, chunks } = await loadMaterialForGeneration(userId, materialId, 'notes can be generated')

  const { systemPrompt, userMessage, citations, truncated, hasContext } = buildNotesPrompt({
    materialName: material.original_filename,
    subjectName: subject?.name,
    chunks,
  })

  if (!hasContext) {
    throw Object.assign(
      new Error('This material doesn\u2019t have enough extracted content to generate notes from yet.'),
      { status: 422 }
    )
  }

  const raw = await generateOnce({ systemPrompt, userMessage, json: true })
  const { title, sections } = parseNotesResponse(raw, citations)
  const enrichedSections = await enrichSectionCitations(userId, sections)

  return saveNotesRow(userId, {
    materialId: material.id,
    subjectId: material.subject_id,
    title,
    sections: enrichedSections,
    truncated,
  })
}

/**
 * Regenerates ONE section of an existing notes document (Sprint 8-11's
 * "regenerate a selected section where practical" requirement). Does NOT
 * persist by itself — mirrors how a full generate/edit is only saved via
 * the explicit Save action; the frontend applies the returned section
 * into its local editor state and the student still needs to Save for it
 * to survive a reload, same "unsaved changes" model as any other edit.
 *
 * @param {string} userId
 * @param {string} materialId
 * @param {string} heading - the section's current heading, to focus regeneration on the same topic
 * @returns {Promise<{ section: object }>}
 */
export async function regenerateNotesSection(userId, materialId, heading) {
  const { material, subject, chunks } = await loadMaterialForGeneration(userId, materialId, 'a section can be regenerated')

  const { systemPrompt, userMessage, citations, hasContext } = buildNotesSectionPrompt({
    materialName: material.original_filename,
    subjectName: subject?.name,
    chunks,
    heading,
  })

  if (!hasContext) {
    throw Object.assign(
      new Error('This material doesn\u2019t have enough extracted content to regenerate this section from yet.'),
      { status: 422 }
    )
  }

  const raw = await generateOnce({ systemPrompt, userMessage, json: true })

  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), { status: 502 })
  }

  const citableByNumber = new Map(citations.map((c) => [c.excerptNumber, c]))
  const section = validateSection(parsed, citableByNumber)
  if (!section) {
    throw Object.assign(new Error('The AI service returned an unexpected response. Please try again.'), { status: 502 })
  }

  const [enriched] = await enrichSectionCitations(userId, [section])
  return { section: enriched }
}

/**
 * Fetches this user's saved notes for a material, or null if none exist
 * yet (a brand-new material, or one the student hasn't generated notes
 * for) — a normal, expected empty state, not an error, same convention
 * as e.g. subjectsService's optional lookups.
 *
 * @param {string} userId
 * @param {string} materialId
 * @returns {Promise<object|null>}
 */
export async function getMaterialNotes(userId, materialId) {
  // Ownership + existence check on the material itself first, so a
  // request for a material that doesn't exist or isn't this user's gets
  // a clean 404 rather than an empty-notes response that could leak
  // "this material id exists" information.
  await getMaterial(userId, materialId)

  const { data, error } = await supabaseAdmin
    .from('material_notes')
    .select('*')
    .eq('user_id', userId)
    .eq('material_id', materialId)
    .maybeSingle()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data ? rowToNotes(data) : null
}

/**
 * Saves (upserts) a student's edited notes for a material — the explicit
 * Save action from the editor. Ownership of materialId is enforced via
 * getMaterial() same as every generation entry point; a row's own
 * `user_id`/`material_id` combination (the unique constraint from
 * migration 0011) is what generateMaterialNotes() above also upserts
 * against, so Generate and Save always write to the same single document.
 *
 * `content` here is already validated by the caller (ai-controller.js /
 * validators.js's isValidNotesContent) against the shape this function
 * persists — this function trusts that validation rather than
 * re-validating, matching how every other write-path service in this app
 * (e.g. subjects-service.js's renameSubject) treats controller-level
 * validation as already having happened.
 *
 * @param {string} userId
 * @param {string} materialId
 * @param {{ title: string, sections: object[] }} content
 * @returns {Promise<{ notes: object }>}
 */
export async function saveMaterialNotes(userId, materialId, { title, sections }) {
  const material = await getMaterial(userId, materialId)
  // A student can add a brand-new section client-side (not from AI
  // generation) before saving — give it a stable id here rather than
  // trusting the client to have generated a collision-free one.
  const sectionsWithIds = sections.map((s) => ({ ...s, id: s.id || cryptoRandomId() }))

  return saveNotesRow(userId, {
    materialId,
    subjectId: material.subject_id,
    title,
    sections: sectionsWithIds,
    // Saving is an edit, not a fresh generation — preserve whatever
    // `truncated` the last real generation recorded rather than
    // resetting it, since an edit doesn't change how much of the source
    // document the notes were originally grounded in.
    truncated: undefined,
  })
}

/**
 * Shared upsert used by both generateMaterialNotes() and
 * saveMaterialNotes() — the single place that writes to material_notes,
 * so Generate and Save can never drift into different row shapes.
 * `truncated: undefined` (from saveMaterialNotes) intentionally leaves
 * the column's current value alone rather than overwriting it with a
 * default, via a read-modify-write when the caller doesn't have a real
 * value to set.
 */
async function saveNotesRow(userId, { materialId, subjectId, title, sections, truncated }) {
  let truncatedToWrite = truncated
  if (truncatedToWrite === undefined) {
    const { data: existing } = await supabaseAdmin
      .from('material_notes')
      .select('truncated')
      .eq('user_id', userId)
      .eq('material_id', materialId)
      .maybeSingle()
    truncatedToWrite = existing?.truncated ?? false
  }

  const { data, error } = await supabaseAdmin
    .from('material_notes')
    .upsert(
      {
        user_id: userId,
        material_id: materialId,
        subject_id: subjectId,
        title,
        content: { sections },
        citations: sections.flatMap((s) => s.citations || []),
        truncated: truncatedToWrite,
      },
      { onConflict: 'user_id,material_id' }
    )
    .select()
    .single()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return { notes: rowToNotes(data) }
}

function rowToNotes(row) {
  return {
    id: row.id,
    materialId: row.material_id,
    subjectId: row.subject_id,
    title: row.title,
    sections: row.content?.sections || [],
    truncated: row.truncated,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  }
}
