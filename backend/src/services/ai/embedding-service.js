import { GoogleGenerativeAI } from '@google/generative-ai'

const GEMINI_API_KEY = process.env.GEMINI_API_KEY
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || 'gemini-embedding-001'

/**
 * gemini-embedding-001's default output is 3072-dimensional (per current
 * Google AI documentation — text-embedding-004, the older 768-dim model,
 * was deprecated January 2026). The installed @google/generative-ai SDK
 * (v0.24.1)'s EmbedContentRequest type doesn't declare an
 * `outputDimensionality` truncation parameter, and while the SDK's
 * runtime embedContent() just serializes whatever object it's given (so
 * truncation would likely still work if passed through), that can't be
 * verified without a live API call in this sandbox. This service uses
 * the model's documented default rather than an unverified truncation
 * option — see Sprint Report for the reasoning.
 */
export const EMBEDDING_DIMENSION = 3072

let client = null
function getClient() {
  if (!GEMINI_API_KEY) {
    throw Object.assign(new Error('Embeddings are not configured yet (missing GEMINI_API_KEY).'), {
      status: 503,
    })
  }
  if (!client) client = new GoogleGenerativeAI(GEMINI_API_KEY)
  return client
}

function getModel() {
  return getClient().getGenerativeModel({ model: EMBEDDING_MODEL })
}

function validateVector(vector) {
  if (!Array.isArray(vector) || vector.length === 0) {
    throw Object.assign(new Error('Embedding provider returned an invalid (empty) vector.'), { status: 502 })
  }
  if (vector.length !== EMBEDDING_DIMENSION) {
    throw Object.assign(
      new Error(
        `Embedding provider returned a vector of unexpected dimension (${vector.length}, expected ${EMBEDDING_DIMENSION}).`
      ),
      { status: 502 }
    )
  }
  if (!vector.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    throw Object.assign(new Error('Embedding provider returned a vector with invalid values.'), { status: 502 })
  }
}

/**
 * Embeds a single piece of text.
 *
 * NOT yet called by document-processing-service.js or anywhere in the
 * upload/reprocess pipeline — this sprint is the embedding foundation
 * only. Sprint 7B-3 wires this in.
 *
 * @param {string} text
 * @returns {Promise<{ vector: number[], model: string }>}
 */
export async function embedText(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw Object.assign(new Error('Cannot embed empty text.'), { status: 400 })
  }

  const model = getModel() // throws its own 503 if unconfigured — not a network error

  let result
  try {
    result = await model.embedContent(text)
  } catch (err) {
    throw Object.assign(new Error(`Embedding request failed: ${err.message}`), { status: 502 })
  }

  const vector = result?.embedding?.values
  validateVector(vector)

  return { vector, model: EMBEDDING_MODEL }
}

/**
 * Embeds multiple texts using the provider's batch endpoint — one
 * network request per batch instead of one per chunk, per the "prefer
 * batching" requirement.
 *
 * Sprint 8-8: previously sent every chunk from a material in a single
 * `batchEmbedContents` call, with no cap. That works for a typical
 * material (tens of chunks) but the actual bound on what can be
 * embedded was only ever the 20MB upload size limit — a large plain
 * text file (TXT has no size discount the way PDF/DOCX/PPTX effectively
 * do, since none of their formatting overhead applies) chunked at
 * ~850 effective characters/chunk (CHUNK_SIZE - CHUNK_OVERLAP) could
 * produce well over ten thousand chunks, all in one batch call — past
 * Google's documented per-batch request limit, so the embedding step
 * would simply fail for the largest allowed uploads. This now splits
 * into fixed-size sub-batches, called sequentially (not concurrently —
 * this is already off the request/response cycle by the time it runs,
 * so there's no user-facing latency reason to parallelize, and
 * sequential keeps this from bursting many large requests at the
 * provider at once), and merges the results back in the original order.
 * For the common case (well under one batch) this is exactly the same
 * single request as before.
 *
 * @param {string[]} texts
 * @returns {Promise<Array<{ vector: number[], model: string }>>}
 */

// Conservative — comfortably under Google's documented per-batch request
// cap for batchEmbedContents, leaving headroom rather than targeting the
// exact limit.
//
// Note (Sprint 8-11): this bound protects against exceeding the
// batchEmbedContents *request-shape* limit. It does NOT protect against
// exceeding the free-tier *quota* (embed_content_free_tier_requests) —
// live testing showed each embedded text inside a batch counts toward
// that quota individually, so a single 100-text batch can consume an
// entire per-minute quota window by itself. Reducing this constant
// would not avoid quota exhaustion (it would just take more, smaller
// requests to hit the same limit) — see embedTextBatchWithRetry below
// for the actual fix (retry + resumable persistence), not batch sizing.
export const MAX_EMBEDDING_BATCH_SIZE = 100

export async function embedTexts(texts) {
  if (!Array.isArray(texts) || texts.length === 0) {
    return []
  }

  const invalidIndex = texts.findIndex((t) => typeof t !== 'string' || !t.trim())
  if (invalidIndex !== -1) {
    throw Object.assign(new Error(`Cannot embed empty text (index ${invalidIndex}).`), { status: 400 })
  }

  console.log(`[embedding] model: ${EMBEDDING_MODEL}`)
  console.log(`[embedding] input chunks: ${texts.length}`)
  console.log(`[embedding] dimensions: ${EMBEDDING_DIMENSION}`)

  const batches = []
  for (let i = 0; i < texts.length; i += MAX_EMBEDDING_BATCH_SIZE) {
    batches.push(texts.slice(i, i + MAX_EMBEDDING_BATCH_SIZE))
  }
  if (batches.length > 1) {
    console.log(`[embedding] splitting into ${batches.length} batches of up to ${MAX_EMBEDDING_BATCH_SIZE}`)
  }

  const results = []
  for (const batch of batches) {
    results.push(...(await embedTextBatch(batch)))
  }
  return results
}

/**
 * One actual `batchEmbedContents` call, for a batch already known to be
 * within MAX_EMBEDDING_BATCH_SIZE. Not exported — embedTexts() above is
 * the only public entry point, so every caller automatically gets the
 * bounded-batch behavior without needing to know about the limit.
 */
async function embedTextBatch(texts) {
  const model = getModel()
  const requests = texts.map((text) => ({ content: { role: 'user', parts: [{ text }] } }))

  let result
  try {
    result = await model.batchEmbedContents({ requests })
  } catch (err) {
    // Never print the API key — err.message from the SDK doesn't include
    // it (it's sent as a header, not part of the error text), but log
    // defensively rather than assuming that always holds.
    console.error('[embedding] error:', err.message)
    throw Object.assign(new Error(`Batch embedding request failed: ${err.message}`), { status: 502 })
  }

  const embeddings = result?.embeddings
  if (!Array.isArray(embeddings) || embeddings.length !== texts.length) {
    console.error(
      `[embedding] error: expected ${texts.length} results, got ${Array.isArray(embeddings) ? embeddings.length : typeof embeddings}`
    )
    throw Object.assign(
      new Error('Embedding provider returned an unexpected number of results for the batch request.'),
      { status: 502 }
    )
  }

  try {
    return embeddings.map((e) => {
      const vector = e?.values
      validateVector(vector)
      return { vector, model: EMBEDDING_MODEL }
    })
  } catch (err) {
    console.error('[embedding] error:', err.message)
    throw err
  }
}

// ---------------------------------------------------------------------
// Quota / rate-limit handling (Sprint 8-11)
//
// Live testing against a 244-chunk document (split into 100/100/44
// batches, per MAX_EMBEDDING_BATCH_SIZE) showed the free tier's
// embed_content_free_tier_requests quota (limit 100) is consumed per
// embedded text, not per batchEmbedContents call — so the very first
// 100-text batch can exhaust an entire per-minute window by itself,
// and every batch after it 429s immediately in the same run. That is
// expected, recoverable provider behavior (not an application bug), so
// the fix is: detect it specifically, back off using the delay Google
// actually tells us to wait, retry a small bounded number of times,
// and — critically — persist whatever succeeded so a later run can
// resume instead of re-embedding from scratch (see
// document-processing-service.js, which calls embedTextBatchWithRetry
// per batch and saves each batch's results immediately on success).
// ---------------------------------------------------------------------

// Total attempts per batch = 1 initial try + this many retries. Kept
// small deliberately: this runs inside a synchronous HTTP request (see
// document-processing-service.js's own note on why), so there's a hard
// ceiling on how long any one batch is allowed to block the caller,
// not just a "don't hammer the provider" concern.
const MAX_EMBEDDING_RETRIES = 2

// Exponential fallback used only when the provider's response doesn't
// include a usable retry delay (see getServerRetryDelayMs below).
const RETRY_BASE_DELAY_MS = 2000

// Hard cap on any single wait, regardless of what the server asks for
// or what exponential backoff would compute. Google's observed
// retryDelay for this quota is ~56s; this leaves headroom above that
// without letting a misbehaving/unexpected value block indefinitely.
const MAX_RETRY_DELAY_MS = 65_000

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * True for Gemini's rate-limit / quota-exhaustion error shape.
 * Exported so document-processing-service.js can tell a temporary
 * rate-limit failure apart from a permanent one when composing the
 * persisted embedding_error / processing_error message (the
 * document_chunks/study_materials schema has no separate status value
 * for this — see migrations 0005/0007 — so the distinction is carried
 * in the error text rather than a new enum state).
 *
 * Checked defensively across more than one possible SDK error shape
 * (a `status` field on the thrown error, or RESOURCE_EXHAUSTED/429
 * appearing in the message/body text) since this could not be
 * confirmed against a live 429 in this sandbox (no network egress) —
 * see the Sprint Report for what was and wasn't verified live.
 */
export function isQuotaExceededError(err) {
  if (err?.status === 429) return true
  const message = typeof err?.message === 'string' ? err.message : ''
  return /RESOURCE_EXHAUSTED/i.test(message) || /"code"\s*:\s*429/.test(message) || /\b429\b/.test(message)
}

/**
 * Extracts Google's server-suggested retry delay in milliseconds, when
 * present, instead of assuming a fixed number. Gemini's 429 responses
 * carry this as a google.rpc.RetryInfo error detail with a duration
 * string (e.g. "56s"); depending on SDK version that can surface as a
 * structured `errorDetails` array on the thrown error, or only inside
 * the raw error message/body text. Both are checked; returns null (not
 * a guessed value) if neither is present, so the caller falls back to
 * fixed exponential backoff rather than fabricating a duration.
 */
function getServerRetryDelayMs(err) {
  const details = err?.errorDetails || err?.response?.errorDetails
  if (Array.isArray(details)) {
    for (const detail of details) {
      const raw = detail?.retryDelay
      if (typeof raw === 'string') {
        const match = /^([\d.]+)s$/.exec(raw.trim())
        if (match) return Math.round(parseFloat(match[1]) * 1000)
      }
    }
  }

  const message = typeof err?.message === 'string' ? err.message : ''
  const match = message.match(/"retryDelay"\s*:\s*"([\d.]+)s"/)
  if (match) return Math.round(parseFloat(match[1]) * 1000)

  return null
}

/**
 * Embeds one batch (already <= MAX_EMBEDDING_BATCH_SIZE items) with
 * bounded retry specifically for rate-limit errors. A non-quota error
 * (bad input, auth failure, provider outage, unexpected response shape)
 * is thrown immediately on the first attempt — retrying something
 * backoff can't fix would just spend the same bounded retry budget for
 * no benefit, and would delay surfacing a real failure to the caller.
 *
 * This does not retry indefinitely and does not loop forever: it makes
 * at most 1 + MAX_EMBEDDING_RETRIES attempts total, then throws the
 * last error so the caller can persist a failed state and stop (see
 * document-processing-service.js).
 *
 * @param {string[]} texts
 * @param {string} [batchLabel] - for log lines only, e.g. "2/3"
 * @returns {Promise<Array<{ vector: number[], model: string }>>}
 */
export async function embedTextBatchWithRetry(texts, batchLabel = '') {
  const label = batchLabel ? ` ${batchLabel}` : ''

  for (let attempt = 0; ; attempt++) {
    try {
      return await embedTextBatch(texts)
    } catch (err) {
      if (!isQuotaExceededError(err) || attempt >= MAX_EMBEDDING_RETRIES) throw err

      const serverDelayMs = getServerRetryDelayMs(err)
      const delayMs = Math.min(serverDelayMs ?? RETRY_BASE_DELAY_MS * 2 ** attempt, MAX_RETRY_DELAY_MS)

      console.log(`[embedding] batch${label} rate limited`)
      console.log(
        `[embedding] retrying in ${Math.round(delayMs / 1000)}s` +
          ` (attempt ${attempt + 2}/${MAX_EMBEDDING_RETRIES + 1}${serverDelayMs != null ? ', server-provided delay' : ', backoff'})`
      )

      await sleep(delayMs)
    }
  }
}
