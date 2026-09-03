import { supabaseAdmin } from '../../db/supabase-client.js'

/**
 * Centralized chunking configuration.
 *
 * CHUNK_SIZE = 1000 characters (~200-250 tokens at a rough 4 chars/token
 * average for English text) is a practical default for RAG-style
 * chunks: large enough to carry real context for a future embedding
 * step, small enough to keep retrieval granular. Deliberately not tuned
 * to any specific embedding model's token limit — Sprint 7B-2 hasn't
 * chosen one yet, and hardcoding around a model now would be premature.
 *
 * CHUNK_OVERLAP = 150 characters (~15% of chunk size) is enough to
 * preserve context across a chunk boundary (a sentence split mid-idea at
 * the edge of one chunk still has some lead-in in the next) without
 * meaningfully duplicating content across the chunk set.
 *
 * Both are passed as function parameters with these as defaults, so
 * changing them later — or exposing them as env vars — doesn't require
 * touching the algorithm itself.
 */
export const CHUNK_CONFIG = {
  CHUNK_SIZE: 1000,
  CHUNK_OVERLAP: 150,
}

function validateConfig(chunkSize, chunkOverlap) {
  if (!Number.isInteger(chunkSize) || chunkSize <= 0) {
    throw Object.assign(new Error('chunkSize must be a positive integer.'), { status: 400 })
  }
  if (!Number.isInteger(chunkOverlap) || chunkOverlap < 0) {
    throw Object.assign(new Error('chunkOverlap must be a non-negative integer.'), { status: 400 })
  }
  if (chunkOverlap >= chunkSize) {
    throw Object.assign(new Error('chunkOverlap must be smaller than chunkSize.'), { status: 400 })
  }
}

function splitIntoParagraphs(text) {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
}

function splitIntoSentences(text) {
  // Simple, deterministic sentence-boundary heuristic — good enough for
  // a text-based chunker; not meant to be linguistically perfect.
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'])/)
    .map((s) => s.trim())
    .filter(Boolean)
}

// Hard-splits a string with no good boundary. Used only as a last resort
// for a single sentence longer than chunkSize, so the packer below is
// guaranteed a finite list of units no larger than chunkSize each —
// which is what actually guarantees the main loop always terminates.
function hardSplit(text, chunkSize) {
  const pieces = []
  for (let i = 0; i < text.length; i += chunkSize) {
    pieces.push(text.slice(i, i + chunkSize))
  }
  return pieces
}

function takeOverlapTail(text, overlap) {
  if (overlap <= 0 || text.length <= overlap) return text
  const tail = text.slice(-overlap)
  // Trim to the next whitespace so the overlap doesn't start mid-word,
  // when reasonably possible.
  const spaceIndex = tail.indexOf(' ')
  return spaceIndex > 0 && spaceIndex < overlap - 1 ? tail.slice(spaceIndex + 1) : tail
}

/**
 * Splits normalized text into ordered, structured chunks. Purely
 * deterministic — no LLM calls, no embeddings involved in deciding
 * boundaries, as required this sprint.
 *
 * Note: because overlap is carried forward as extra lead-in text, a
 * chunk immediately following a split can be up to `chunkOverlap`
 * characters longer than `chunkSize` — this is intentional (overlap is
 * additive context, not counted against the size budget) and bounded,
 * never unbounded.
 *
 * @param {string} text - normalized extracted text
 * @param {object} [options]
 * @param {number} [options.chunkSize]
 * @param {number} [options.chunkOverlap]
 * @returns {Array<{ chunkIndex: number, content: string, characterCount: number }>}
 */
export function chunkText(text, options = {}) {
  const chunkSize = options.chunkSize ?? CHUNK_CONFIG.CHUNK_SIZE
  const chunkOverlap = options.chunkOverlap ?? CHUNK_CONFIG.CHUNK_OVERLAP
  validateConfig(chunkSize, chunkOverlap)

  if (!text || !text.trim()) return []

  // Flatten to a list of units (paragraphs, or — for any paragraph that
  // alone exceeds chunkSize — its sentences, or — for any sentence that
  // still exceeds chunkSize — hard-split pieces). Every unit is
  // guaranteed <= chunkSize before packing begins.
  const units = []
  for (const paragraph of splitIntoParagraphs(text)) {
    if (paragraph.length <= chunkSize) {
      units.push(paragraph)
      continue
    }
    for (const sentence of splitIntoSentences(paragraph)) {
      if (sentence.length <= chunkSize) {
        units.push(sentence)
      } else {
        units.push(...hardSplit(sentence, chunkSize))
      }
    }
  }

  const chunks = []
  let current = ''

  function pushCurrent() {
    const content = current.trim()
    if (content) {
      chunks.push({ chunkIndex: chunks.length, content, characterCount: content.length })
    }
  }

  for (const unit of units) {
    const candidate = current ? `${current}\n\n${unit}` : unit

    if (candidate.length <= chunkSize) {
      current = candidate
      continue
    }

    if (current) {
      pushCurrent()
      const overlapTail = takeOverlapTail(current, chunkOverlap)
      current = overlapTail ? `${overlapTail}\n\n${unit}` : unit
    } else {
      // A single unit alone (already guaranteed <= chunkSize by the
      // pre-splitting above) becomes its own chunk.
      current = unit
    }
  }
  pushCurrent()

  return chunks
}

/**
 * Replaces all chunks for a material: delete existing rows for
 * material_id, then insert the fresh set. This is what guarantees
 * reprocessing produces exactly one current chunk set — never an
 * accumulation of duplicates across repeated processing runs.
 *
 * `material` is expected to already be ownership-verified by the caller
 * (document-processing-service.js only ever receives a material fetched
 * via materials-service.getMaterial(userId, id), which throws 404 if not
 * owned) — user_id/subject_id on every inserted row come from that
 * already-verified material, not from any caller-supplied value.
 */
export async function replaceChunksForMaterial(material, chunks) {
  const { error: deleteError } = await supabaseAdmin
    .from('document_chunks')
    .delete()
    .eq('material_id', material.id)

  if (deleteError) throw Object.assign(new Error(deleteError.message), { status: 500 })

  if (chunks.length === 0) return []

  const rows = chunks.map((chunk) => ({
    material_id: material.id,
    user_id: material.user_id,
    subject_id: material.subject_id,
    chunk_index: chunk.chunkIndex,
    content: chunk.content,
    character_count: chunk.characterCount,
  }))

  const { data, error } = await supabaseAdmin.from('document_chunks').insert(rows).select()
  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data
}

/**
 * Reconciles a material's stored chunks with a freshly computed chunk
 * set from (re-)extraction, WITHOUT discarding embeddings for chunks
 * whose content hasn't actually changed.
 *
 * Sprint 8-11: replaceChunksForMaterial's delete-then-insert (above)
 * made *every* reprocess — including a Reprocess triggered purely to
 * retry embeddings after a rate-limit failure — generate brand-new
 * chunk rows with fresh ids and embedding_status reset to 'pending',
 * even when extraction produced byte-identical chunks to last time.
 * That made resuming impossible: Reprocess always re-embedded every
 * chunk from scratch, immediately re-triggering the same quota
 * exhaustion it was meant to recover from. Chunking is fully
 * deterministic (same extracted_text + same chunking config always
 * produces the same content at each index), so this diffs by
 * (chunk_index, content) instead of blindly replacing everything:
 *
 *  - unchanged content at an index -> row (and its embedding /
 *    embedding_status / embedded_at) is left completely untouched
 *  - changed or new content at an index -> row is inserted/updated
 *    with embedding fields reset to 'pending' (the old embedding, if
 *    any, is now stale for this content and must be regenerated)
 *  - indexes beyond the new chunk count are deleted (extraction
 *    produced fewer chunks than before)
 *
 * No schema change — this only changes which rows get written, not
 * what document_chunks looks like.
 *
 * @param {object} material - a full study_materials row (ownership
 *   already verified by the caller, same contract as
 *   replaceChunksForMaterial above)
 * @param {Array<{chunkIndex:number, content:string, characterCount:number}>} chunks
 * @returns {Promise<Array>} the material's full current chunk rows,
 *   in chunk_index order, each including embedding_status — this is
 *   what the embedding step below reads to know what's already done.
 */
export async function syncChunksForMaterial(material, chunks) {
  const { data: existing, error: fetchError } = await supabaseAdmin
    .from('document_chunks')
    .select('id, chunk_index, content')
    .eq('material_id', material.id)

  if (fetchError) throw Object.assign(new Error(fetchError.message), { status: 500 })

  const existingByIndex = new Map((existing || []).map((row) => [row.chunk_index, row]))

  const toInsert = []
  const toUpdate = []

  for (const chunk of chunks) {
    const existingRow = existingByIndex.get(chunk.chunkIndex)

    if (existingRow && existingRow.content === chunk.content) {
      continue // untouched — preserves embedding/embedding_status as-is
    }

    if (existingRow) {
      toUpdate.push({ id: existingRow.id, content: chunk.content, character_count: chunk.characterCount })
    } else {
      toInsert.push({
        material_id: material.id,
        user_id: material.user_id,
        subject_id: material.subject_id,
        chunk_index: chunk.chunkIndex,
        content: chunk.content,
        character_count: chunk.characterCount,
      })
    }
  }

  const staleIds = (existing || []).filter((row) => row.chunk_index >= chunks.length).map((row) => row.id)

  if (staleIds.length > 0) {
    const { error: deleteError } = await supabaseAdmin.from('document_chunks').delete().in('id', staleIds)
    if (deleteError) throw Object.assign(new Error(deleteError.message), { status: 500 })
  }

  for (const update of toUpdate) {
    const { error } = await supabaseAdmin
      .from('document_chunks')
      .update({
        content: update.content,
        character_count: update.character_count,
        // Content changed — any previously-saved embedding is now
        // stale for this row and must be regenerated.
        embedding: null,
        embedding_status: 'pending',
        embedding_error: null,
        embedded_at: null,
        embedding_model: null,
      })
      .eq('id', update.id)
    if (error) throw Object.assign(new Error(error.message), { status: 500 })
  }

  if (toInsert.length > 0) {
    const { error } = await supabaseAdmin.from('document_chunks').insert(toInsert)
    if (error) throw Object.assign(new Error(error.message), { status: 500 })
  }

  const { data: finalRows, error: finalError } = await supabaseAdmin
    .from('document_chunks')
    .select('*')
    .eq('material_id', material.id)
    .order('chunk_index', { ascending: true })

  if (finalError) throw Object.assign(new Error(finalError.message), { status: 500 })
  return finalRows
}

/**
 * Marks a set of chunks' embedding_status in one query. Used to flip
 * chunks to 'processing' right before embedding starts, and to 'failed'
 * (with a sanitized error) if embedding generation fails partway through.
 */
export async function markChunksEmbeddingStatus(chunkIds, status, errorMessage = null) {
  if (!chunkIds || chunkIds.length === 0) return

  const patch = { embedding_status: status }
  if (status === 'failed') patch.embedding_error = errorMessage
  if (status === 'processing') patch.embedding_error = null

  const { error } = await supabaseAdmin.from('document_chunks').update(patch).in('id', chunkIds)
  if (error) throw Object.assign(new Error(error.message), { status: 500 })
}

/**
 * Saves a generated embedding vector onto its chunk row and marks it
 * completed. One request per chunk — Supabase's JS client doesn't support
 * a single bulk UPDATE with per-row differing values, and this sprint's
 * scope explicitly excludes building a queue/batching system for this;
 * the loop is bounded by one material's chunk count (a handful to a few
 * dozen), not unbounded background work.
 *
 * The vector is sent as pgvector's documented text literal format
 * ("[v1,v2,...]") rather than a raw JS array, since that's the format
 * verified in pgvector's own docs — this couldn't be tested against a
 * live database in this sandbox, so the more conservative, documented
 * format was chosen over relying on an unverified implicit JSON cast.
 *
 * @param {Array<{ id: string, vector: number[], model: string }>} embeddedChunks
 */
export async function saveChunkEmbeddings(embeddedChunks) {
  const embeddedAt = new Date().toISOString()

  for (const chunk of embeddedChunks) {
    const { error } = await supabaseAdmin
      .from('document_chunks')
      .update({
        embedding: `[${chunk.vector.join(',')}]`,
        embedding_status: 'completed',
        embedding_model: chunk.model,
        embedded_at: embeddedAt,
        embedding_error: null,
      })
      .eq('id', chunk.id)

    if (error) throw Object.assign(new Error(error.message), { status: 500 })
  }
}
