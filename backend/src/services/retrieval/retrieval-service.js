import { supabaseAdmin } from '../../db/supabase-client.js'
import { embedText } from '../ai/embedding-service.js'
import { getSubject } from '../subjects/subjects-service.js'

// Sprint 7D-3: centralized retrieval tuning. Both values live here (not
// scattered as magic numbers at call sites) so retrieval behavior has a
// single source of truth and a single place to document *why* the
// defaults are what they are.

// How many candidate chunks to ask the database for when the caller
// doesn't specify. Unchanged in value from the original Sprint 7C-1
// default (10) — Sprint 7D-3 doesn't retune this, only names it and
// removes the duplicate hardcoded `limit: 8` that had drifted into
// conversation-service.js's call site.
export const DEFAULT_RETRIEVAL_LIMIT = 10

// Minimum cosine similarity (0-1, matches match_document_chunks's
// `1 - cosine_distance`) a chunk must clear to be considered relevant
// enough to hand to the model at all. Chosen as a conservative starting
// point, not a tuned value from production query/answer data:
//   - Cosine similarity from Gemini text embeddings for two passages that
//     are genuinely topically related typically lands well above 0.5;
//     similarity for unrelated passages typically falls below it.
//   - 0.5 sits below that "genuinely related" range on purpose, so it
//     only cuts the clearly-irrelevant tail (near-zero or negative
//     similarity, or content from an unrelated subject that slipped past
//     keyword overlap) rather than aggressively pruning borderline-but-
//     still-useful context — false negatives (dropping a marginally
//     relevant chunk) are worse for a study assistant than false
//     positives (including one that turns out not to matter, which the
//     model can already recognize and set aside per the "prefer only
//     when relevant" prompt instructions).
//   - This is a starting default, not a final answer — it should be
//     revisited once there's real query/relevance data to tune against
//     (e.g. do students report answers as ungrounded, or as missing
//     material that should have matched?).
export const MIN_SIMILARITY_THRESHOLD = 0.5

// Sprint 7D-4: defensive validation of what match_document_chunks
// returns, applied at this single boundary before any row reaches
// conversation-service.js / prompt-builder.js. Not expected to trigger
// under normal operation — document_chunks has a unique
// (material_id, chunk_index) constraint and every column read here is
// NOT NULL in the schema (migrations 0006/0007), and the RPC (migration
// 0008) is a plain non-joining select/order/limit with no way to
// multiply or corrupt rows. This is cheap insurance against a malformed
// or duplicate row ever reaching the prompt builder (which would throw
// on non-string content, since `chunk?.content?.trim()` only guards
// against null/undefined, not other types) or citation metadata —
// rather than a real expectation that these currently occur.
function isUsableChunkRow(row) {
  return Boolean(
    row &&
      typeof row.content === 'string' &&
      row.content.trim().length > 0 &&
      typeof row.similarity === 'number' &&
      Number.isFinite(row.similarity) &&
      typeof row.material_id === 'string' &&
      row.material_id.length > 0 &&
      typeof row.subject_id === 'string' &&
      row.subject_id.length > 0 &&
      Number.isInteger(row.chunk_index)
  )
}

/**
 * Semantic search over document_chunks. This is retrieval only — it
 * returns ranked chunk content and nothing else. No prompt assembly, no
 * call to gemini-service.js, no AI answer generation; that integration
 * is explicitly a later sprint.
 *
 * @param {object} params
 * @param {string} params.userId
 * @param {string} [params.subjectId] - optional; scopes the search to one subject
 * @param {string} [params.materialId] - optional (Sprint 8-23); scopes the
 *   search to exactly one material — used by the Document Workspace's
 *   "ask about the active material" flow (conversation-service.js) so
 *   retrieval never surfaces chunks from a different material in the
 *   same subject while a student has one selected. Ownership of
 *   materialId is NOT re-checked here — same convention as subjectId
 *   below and as getAllMaterialChunks()'s doc comment: callers
 *   (conversation-service.js) only ever pass a materialId after their
 *   own getMaterial(userId, id) ownership check, and this RPC call is
 *   itself still scoped by filter_user_id regardless, so a foreign
 *   material_id can never surface another user's chunks even if a bad
 *   materialId reached this function directly.
 * @param {string} params.query
 * @param {number} [params.limit] - defaults to DEFAULT_RETRIEVAL_LIMIT
 * @param {number} [params.minSimilarity] - defaults to MIN_SIMILARITY_THRESHOLD;
 *   chunks scoring below this are dropped before returning, never seen by
 *   the caller
 * @returns {Promise<Array<{ materialId, subjectId, chunkIndex, content, similarity }>>}
 *   Ranked highest-similarity-first (unchanged — the underlying SQL
 *   function's ORDER BY is untouched), filtered to similarity >=
 *   minSimilarity, with malformed rows dropped and duplicates (by row id)
 *   collapsed to their first occurrence (Sprint 7D-4). Empty array (not
 *   an error) when nothing matches or nothing clears the threshold.
 */
export async function searchRelevantChunks({ userId, subjectId, materialId, query, limit, minSimilarity }) {
  if (typeof query !== 'string' || !query.trim()) {
    throw Object.assign(new Error('Query is required.'), { status: 400 })
  }

  if (subjectId) {
    // Reuses the existing ownership check rather than duplicating the
    // query, but this endpoint's contract calls for 400 (not
    // subjects-service's 404) for any subject that doesn't resolve —
    // both "doesn't exist" and "not owned by this user" collapse to the
    // same "invalid subject" signal here.
    try {
      await getSubject(userId, subjectId)
    } catch {
      throw Object.assign(new Error('Invalid subject.'), { status: 400 })
    }
  }

  const matchCount = Number.isInteger(limit) && limit > 0 ? limit : DEFAULT_RETRIEVAL_LIMIT
  const threshold = typeof minSimilarity === 'number' && !Number.isNaN(minSimilarity) ? minSimilarity : MIN_SIMILARITY_THRESHOLD

  const { vector } = await embedText(query)

  const { data, error } = await supabaseAdmin.rpc('match_document_chunks', {
    query_embedding: `[${vector.join(',')}]`,
    match_count: matchCount,
    filter_subject_id: subjectId || null,
    filter_user_id: userId,
    filter_material_id: materialId || null,
  })

  if (error) {
    throw Object.assign(new Error(`Retrieval failed: ${error.message}`), { status: 500 })
  }

  // Threshold applied here, after the DB call, rather than in SQL — the
  // ranking, ownership, and subject filtering stay exactly as
  // match_document_chunks (migration 0008) already does them; this just
  // trims the low-relevance tail of what it returns. A chunk below the
  // threshold never reaches conversation-service.js, so it can't end up
  // in the prompt or in citation metadata.
  //
  // isUsableChunkRow and the de-dup pass (Sprint 7D-4) run in the same
  // pipeline for the same reason: one narrow boundary that everything
  // downstream can trust, rather than every consumer re-checking shape.
  const seen = new Set()
  return (data || [])
    .filter(isUsableChunkRow)
    .filter((row) => row.similarity >= threshold)
    .filter((row) => {
      const key = row.id || `${row.material_id}:${row.chunk_index}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map((row) => ({
      materialId: row.material_id,
      subjectId: row.subject_id,
      chunkIndex: row.chunk_index,
      content: row.content,
      similarity: row.similarity,
    }))
}

/**
 * Sprint 8-3: full-document retrieval for Material Summary.
 *
 * searchRelevantChunks() above is similarity search against a query —
 * there's no natural "query" for "summarize this whole document," and
 * asking it to would just re-run retrieval against something like the
 * material's filename and get back a handful of only-vaguely-relevant
 * chunks, not the document. So this is a deliberately different, much
 * simpler read path: every chunk already stored for one material,
 * straight from document_chunks, in original document order — no
 * embedding call, no similarity threshold, no ranking. It reuses the
 * exact same storage this whole feature already relies on; it just reads
 * all of it instead of a semantically-ranked subset.
 *
 * Ownership is NOT re-checked here — same convention as
 * getMaterialsByIds() in materials-service.js. Callers (summary-service.js)
 * are expected to have already called materials-service.getMaterial(userId, id),
 * which throws 404 for a material that doesn't exist or isn't owned by
 * this user, before ever reaching this function.
 *
 * @param {string} materialId
 * @returns {Promise<Array<{ materialId, subjectId, chunkIndex, content, similarity: null }>>}
 *   Ordered by chunk_index ascending (document order). `similarity` is
 *   always null — these weren't ranked, they're the whole document —
 *   kept in the shape only so this drops into buildContextBlock()
 *   (prompt-builder.js) unchanged.
 */
export async function getAllMaterialChunks(materialId) {
  const { data, error } = await supabaseAdmin
    .from('document_chunks')
    .select('material_id, subject_id, chunk_index, content')
    .eq('material_id', materialId)
    .order('chunk_index', { ascending: true })

  if (error) {
    throw Object.assign(new Error(`Failed to load material content: ${error.message}`), { status: 500 })
  }

  return (data || [])
    .filter((row) => typeof row.content === 'string' && row.content.trim().length > 0)
    .map((row) => ({
      materialId: row.material_id,
      subjectId: row.subject_id,
      chunkIndex: row.chunk_index,
      content: row.content,
      similarity: null,
    }))
}
