import * as storageService from '../storage/storage-service.js'
import { updateProcessingState } from '../materials/materials-service.js'
import {
  chunkText,
  syncChunksForMaterial,
  markChunksEmbeddingStatus,
  saveChunkEmbeddings,
} from './chunking-service.js'
import { embedTextBatchWithRetry, isQuotaExceededError, MAX_EMBEDDING_BATCH_SIZE } from '../ai/embedding-service.js'
import { parsePdf } from './parsers/pdf-parser.js'
import { parseDocx } from './parsers/docx-parser.js'
import { parsePptx } from './parsers/pptx-parser.js'
import { parseTxt } from './parsers/txt-parser.js'
import { normalizeText } from './text-normalizer.js'
import { transcribeAudio } from '../audio/transcription-service.js'
import { isAllowedAudioType } from '../../utils/validators.js'

/**
 * Dispatch table keyed by the same mime types already gated at upload
 * time (utils/validators.js ALLOWED_MATERIAL_MIME_TYPES) — this is not a
 * second type system, just routing an already-validated type to its parser.
 */
const PARSERS = {
  'application/pdf': parsePdf,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': parseDocx,
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': parsePptx,
  'text/plain': parseTxt,
}

/**
 * Orchestrates processing for one material: determine type -> retrieve
 * file -> extract text -> normalize -> chunk -> store chunks -> generate
 * embeddings -> store embeddings -> update status.
 *
 * Deliberately synchronous for this sprint (acceptable given the
 * existing 20MB material size limit) — but every step here is a
 * discrete, awaitable unit with no hidden state, so introducing
 * background/queued processing later means changing what *calls* this
 * function, not rewriting its internals.
 *
 * Never throws — always resolves to the material row in its final state
 * (completed or failed), so callers (the process endpoint, and the
 * upload flow's automatic trigger) don't need their own try/catch around
 * processing specifically.
 *
 * @param {object} material - a full study_materials row
 * @returns {Promise<object>} the updated material row
 */
export async function processDocument(material) {
  try {
    return await runProcessing(material)
  } catch (err) {
    // Sprint 8-22 bug fix. Every individual step below already has its
    // own try/catch that turns a known failure into a clean 'failed'
    // updateProcessingState() call — but two things were NOT covered
    // before this wrapper existed: the very first status write (the
    // 'processing' transition, before any per-step try/catch begins)
    // and the final 'completed' write. If either of those DB calls
    // itself threw (a transient Supabase blip, not a content problem),
    // that exception propagated all the way out of processDocument,
    // past the "never throws" contract documented above, and out
    // through the controller's outer try/catch as an untyped 500 —
    // this is the most likely explanation for the plain 500s seen in
    // Sprint 8-22's bug report alongside the 422s/502s from YouTube's
    // own error paths, since this function runs for every material type
    // (including a freshly-imported YouTube transcript) right after
    // creation. It also matches Bug 2 requirement 3: without this, a
    // failure at exactly one of those two points left the row stuck at
    // 'processing' forever, since nothing ever wrote 'failed' to it.
    //
    // This is a last-resort safety net, not a substitute for the
    // targeted per-step handling above — every failure that already had
    // a specific, safe message keeps it; this only catches what nothing
    // else caught.
    console.error('[document-processing] Unexpected failure:', err)

    try {
      return await updateProcessingState(material.id, {
        processing_status: 'failed',
        processing_error: 'Something went wrong while processing this material. Please try reprocessing it.',
      })
    } catch (writeErr) {
      // The DB write itself is what's failing (the outage is likely at
      // the database, not in this function) — there is nothing left to
      // retry here. Still honor the "never throws" contract: return a
      // best-effort, non-persisted view of the failure rather than
      // letting this propagate as an untyped 500, so the caller and the
      // student at least see a real status instead of a generic crash.
      console.error('[document-processing] Could not persist failed status either:', writeErr)
      return {
        ...material,
        processing_status: 'failed',
        processing_error: 'Something went wrong while processing this material. Please try reprocessing it.',
      }
    }
  }
}

async function runProcessing(material) {
  // Sprint 8-19: Audio + Transcription. An audio material's mime_type is
  // the real audio format (audio/mpeg, audio/wav — see
  // materials-service.js's uploadAudioMaterial), never one of the
  // document PARSERS keys above, so it's routed to transcription instead
  // of the parser dispatch table. Everything from "extractedText" onward
  // below (chunking, embeddings, processing_status) is the exact same
  // shared continuation every other material type already goes through —
  // no second pipeline.
  const isAudio = material.source_type === 'audio' || isAllowedAudioType(material.mime_type)
  const parser = isAudio ? null : PARSERS[material.mime_type]

  if (!isAudio && !parser) {
    return updateProcessingState(material.id, {
      processing_status: 'failed',
      processing_error: 'Unsupported file type for text extraction.',
    })
  }

  await updateProcessingState(material.id, { processing_status: 'processing', processing_error: null })

  let buffer
  try {
    buffer = await storageService.downloadFile(material.storage_path)
  } catch {
    // Never surface the raw storage error (could reveal internal paths).
    return updateProcessingState(material.id, {
      processing_status: 'failed',
      processing_error: 'Could not retrieve the stored file.',
    })
  }

  let extractedText
  let audioMetadataPatch = {}
  if (isAudio) {
    try {
      const transcribed = await transcribeAudio(buffer, material.mime_type)
      extractedText = normalizeText(transcribed.text)
      // Merges into whatever source_metadata already exists (currently
      // just {} for audio at insert time — see uploadAudioMaterial) —
      // only real, provider-observed fields, nothing fabricated, same
      // convention as createYoutubeMaterial's source_metadata.
      audioMetadataPatch = {
        source_metadata: {
          ...(material.source_metadata || {}),
          duration_seconds: transcribed.durationSeconds,
          transcript_truncated: transcribed.truncated,
          transcription_model: process.env.WHISPER_MODEL || 'Xenova/whisper-tiny.en',
        },
      }
    } catch (err) {
      // Typed errors from transcription-service.js (DECODE_ERROR,
      // EMPTY_AUDIO, UNSUPPORTED_FORMAT, MODEL_UNAVAILABLE,
      // TRANSCRIPTION_FAILED, EMPTY_TRANSCRIPT) already carry a safe,
      // specific message — never a raw stack trace.
      const safeMessage = err.code ? err.message : 'Transcription failed for this audio file.'
      return updateProcessingState(material.id, { processing_status: 'failed', processing_error: safeMessage })
    }
  } else {
    try {
      extractedText = await parser(buffer)
    } catch (err) {
      // Parser-thrown errors with a `code` are already written as
      // user-safe messages (see parsers/*.js); anything else (an
      // unexpected internal exception) gets a generic message instead of
      // a raw stack trace.
      const safeMessage = err.code ? err.message : 'Text extraction failed for this file.'
      return updateProcessingState(material.id, { processing_status: 'failed', processing_error: safeMessage })
    }
  }

  // Chunking (Sprint 7B-1). A failure here must not leave the material
  // marked "completed" — the extracted text is real, but without chunks
  // there's nothing for future retrieval to use.
  //
  // Sprint 8-11: uses syncChunksForMaterial (diff-based) instead of
  // replaceChunksForMaterial (delete-then-insert) so that a Reprocess
  // run — including one whose only purpose is retrying embeddings after
  // a rate-limit failure — doesn't discard embeddings for chunks whose
  // content hasn't changed. See chunking-service.js for the reasoning.
  let allChunks
  try {
    const chunks = chunkText(extractedText)
    allChunks = await syncChunksForMaterial(material, chunks)
  } catch (err) {
    console.error('[chunking] Failed:', err)

    return updateProcessingState(material.id, {
      processing_status: 'failed',
      processing_error: 'Failed to split this document into chunks.',
      extracted_text: extractedText,
    })
  }

  // Embedding (Sprint 7B-3; made quota-aware and resumable in
  // Sprint 8-11). Nothing to embed is a valid end state (e.g. extraction
  // produced no chunkable content) — not a failure.
  if (allChunks.length > 0) {
    const alreadyEmbedded = allChunks.filter((c) => c.embedding_status === 'completed')
    const pending = allChunks.filter((c) => c.embedding_status !== 'completed')

    if (alreadyEmbedded.length > 0) {
      console.log(`[embedding] skipped ${alreadyEmbedded.length} already-embedded chunks`)
    }

    // Processed one MAX_EMBEDDING_BATCH_SIZE group at a time, with each
    // batch's results persisted immediately on success (not buffered
    // until the whole document finishes) — this is what makes a later
    // Reprocess resumable: if batch 2 of 3 permanently fails, batch 1's
    // embeddings are already saved and won't be regenerated next run
    // (they're already 'completed', so they fall into alreadyEmbedded
    // above and are skipped).
    //
    // On a batch that exhausts its retries (see
    // embedTextBatchWithRetry — bounded, not indefinite), this loop
    // stops rather than trying the remaining batches: once the provider
    // has rate-limited one batch in this run, later batches in the same
    // run are essentially certain to hit the same 429 immediately, so
    // continuing would only spend the retry budget again for no benefit
    // while holding this synchronous request open longer. The unattempted
    // chunks are simply left as they were (still not 'completed') for
    // the next Reprocess to pick up.
    for (let i = 0; i < pending.length; i += MAX_EMBEDDING_BATCH_SIZE) {
      const batch = pending.slice(i, i + MAX_EMBEDDING_BATCH_SIZE)
      const batchNumber = Math.floor(i / MAX_EMBEDDING_BATCH_SIZE) + 1
      const batchCount = Math.ceil(pending.length / MAX_EMBEDDING_BATCH_SIZE)
      const batchLabel = `${batchNumber}/${batchCount}`
      const batchIds = batch.map((c) => c.id)

      console.log(`[embedding] batch ${batchLabel}`)

      try {
        await markChunksEmbeddingStatus(batchIds, 'processing')

        const embeddings = await embedTextBatchWithRetry(
          batch.map((c) => c.content),
          batchLabel
        )

        await saveChunkEmbeddings(
          batch.map((chunk, idx) => ({
            id: chunk.id,
            vector: embeddings[idx].vector,
            model: embeddings[idx].model,
          }))
        )

        console.log(`[embedding] completed ${alreadyEmbedded.length + i + batch.length}/${allChunks.length} chunks`)
      } catch (err) {
        const quotaExceeded = isQuotaExceededError(err)

        // Log the real error server-side for debugging — never surface
        // it to the user (could reveal API details), but it must not be
        // lost either.
        console.error(`[embedding] batch ${batchLabel} failed permanently${quotaExceeded ? ' (rate limited)' : ''}:`, err)

        // Distinguishes temporary rate-limiting from a permanent failure
        // in the persisted message itself — the document_chunks /
        // study_materials schema has no separate status value for this
        // (migrations 0005/0007 fix embedding_status/processing_status
        // to 'pending'|'processing'|'completed'|'failed'), so the
        // distinction is carried in the error text rather than a new
        // enum state, and it's what tells the user (and a future retry)
        // that this is worth simply trying again shortly, not a
        // permanent problem with the file.
        const safeMessage = quotaExceeded
          ? `Embedding is temporarily rate-limited by the AI provider. ${alreadyEmbedded.length + i} of ${allChunks.length} chunks were embedded successfully — reprocess this material in a minute or two to continue from where it left off.`
          : 'Failed to generate embeddings for this document.'

        // Best-effort — if this itself fails, the material-level
        // 'failed' status below is still the authoritative signal.
        // Only this batch's chunks are marked failed; earlier batches
        // already persisted as 'completed' above are untouched.
        await markChunksEmbeddingStatus(batchIds, 'failed', safeMessage).catch(() => {})

        return updateProcessingState(material.id, {
          processing_status: 'failed',
          processing_error: safeMessage,
          // Extracted text AND chunks (including any already-completed
          // embeddings from this or a prior run) remain in place, so
          // reprocessing resumes instead of starting over.
          extracted_text: extractedText,
        })
      }
    }
  }

  return updateProcessingState(material.id, {
    processing_status: 'completed',
    processing_error: null,
    extracted_text: extractedText,
    processed_at: new Date().toISOString(),
    ...audioMetadataPatch,
  })
}
