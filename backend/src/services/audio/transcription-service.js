/**
 * Transcription Service (Sprint 8-19).
 *
 * The ONLY module permitted to run speech-to-text — everything downstream
 * (document-processing-service.js, materials-service.js) only ever sees
 * this module's `{ text, durationSeconds, truncated }` shape. Same "one
 * adapter module per external/heavy provider" convention
 * youtube-source-service.js established in Sprint 8-18 and
 * web-search-service.js established in Sprint 8-16.
 *
 * ZERO-COST, LOCAL, NO API KEY: uses @xenova/transformers (Transformers.js)
 * running OpenAI's Whisper model fully locally via ONNX Runtime — the
 * exact same "pure npm package doing local ML inference, no external API,
 * no card, ₹0" pattern this codebase already uses for OCR
 * (tesseract.js — see parsers/pdf-ocr-fallback.js). No request ever goes
 * to a paid transcription provider.
 *
 * What "local" actually means here, honestly stated: the Whisper model
 * WEIGHTS (~40MB for whisper-tiny.en) are downloaded once, on first use,
 * from Hugging Face's public model hub and cached to disk
 * (WHISPER_CACHE_DIR below) — after that first download, every
 * transcription runs fully offline with no further network calls. This
 * is a one-time, unauthenticated, free download of open-weights model
 * files, not a paid API call per transcription. It could not be verified
 * with a live run in the sandbox this sprint was built in (that sandbox's
 * network egress allowlist doesn't include huggingface.co — see
 * SPRINT_HISTORY.md) — the decode path (WAV/MP3 -> PCM) and the
 * pipeline wiring were verified directly; the actual first-run model
 * download must be verified in an environment with real internet access
 * before this is considered live-tested end-to-end.
 *
 * FORMAT SUPPORT — see the M4A note in validators.js: only WAV and MP3
 * are accepted at all (isAllowedAudioType), because both have a genuine
 * pure-JS/WASM decode path to raw PCM with no native/ffmpeg dependency:
 *   - WAV via `wav-decoder` (the format is uncompressed PCM in a simple
 *     container — trivial, no real "decoding" involved).
 *   - MP3 via `mpg123-decoder` (a WASM build of mpg123, ships a
 *     precompiled .wasm — no native compile step, no ffmpeg binary).
 * Whisper's ASR pipeline expects 16kHz mono Float32 PCM samples;
 * resampleTo16kMono() below is the only place that touches sample-rate/
 * channel conversion, so both decoders feed a single shared path into
 * the model.
 *
 * Never fabricates content: if decoding fails, produces silence/empty
 * output, or the model itself fails, this throws a typed error (see the
 * *_ERROR codes below) rather than inventing transcript text — same
 * "typed error, never a fabricated result" convention as
 * youtube-source-service.js's acquireYoutubeSource.
 */

import wav from 'wav-decoder'
import { MPEGDecoder } from 'mpg123-decoder'

// Caps how much transcript text this service will ever return, independent
// of how long the source audio is — same "never trust a length from an
// external/heavy process" convention as youtube-source-service.js's
// MAX_TRANSCRIPT_CHARS. Smaller than YouTube's 500,000 ceiling: an
// 80MB-capped MP3/WAV upload (MAX_AUDIO_SIZE_BYTES) is realistically at
// most a couple of hours of speech, and Whisper's own output is fairly
// dense text, so this is a generous-but-real ceiling, not a product
// limit meant to bind in practice.
export const MAX_TRANSCRIPT_CHARS = 200_000

// Bounds how much audio this service will actually feed the model in one
// call, independent of MAX_AUDIO_SIZE_BYTES (a size cap, not a duration
// cap — WAV at various bit depths/sample rates has a very different
// size-to-duration ratio than MP3). Whisper's model itself processes
// audio in fixed ~30-second windows internally regardless of clip
// length, so this isn't a model limitation being worked around — it's a
// deliberate ceiling on how long a single synchronous request (this
// project's processing is deliberately synchronous — see
// document-processing-service.js) is allowed to hold the connection
// open transcribing. Audio beyond this is truncated, not rejected
// outright, same "truncate, don't discard" precedent as
// youtube-source-service.js.
export const MAX_AUDIO_DURATION_SECONDS = 3 * 60 * 60 // 3 hours

const TARGET_SAMPLE_RATE = 16_000

const WHISPER_MODEL = process.env.WHISPER_MODEL || 'Xenova/whisper-tiny.en'

function transcriptionError(message, code, status) {
  return Object.assign(new Error(message), { code, status })
}

/**
 * Averages multi-channel PCM down to mono and linearly resamples to
 * 16kHz — the exact input shape @xenova/transformers' ASR pipeline
 * expects. Linear interpolation (not a proper sinc/polyphase resampler):
 * adequate for speech-to-text, where the model itself is far more
 * sensitive to phonetic content than to resampling artifacts — a full
 * DSP-grade resampler would be over-engineering for this use case.
 *
 * @param {Float32Array[]} channelData - one Float32Array per channel
 * @param {number} sourceSampleRate
 * @returns {Float32Array} mono, 16kHz
 */
export function resampleTo16kMono(channelData, sourceSampleRate) {
  const numChannels = channelData.length
  const numSamples = channelData[0]?.length || 0

  const mono = new Float32Array(numSamples)
  for (let i = 0; i < numSamples; i++) {
    let sum = 0
    for (let c = 0; c < numChannels; c++) sum += channelData[c][i] || 0
    mono[i] = sum / numChannels
  }

  if (sourceSampleRate === TARGET_SAMPLE_RATE) return mono

  const ratio = sourceSampleRate / TARGET_SAMPLE_RATE
  const outLength = Math.floor(numSamples / ratio)
  const out = new Float32Array(outLength)

  for (let i = 0; i < outLength; i++) {
    const srcPos = i * ratio
    const idx0 = Math.floor(srcPos)
    const idx1 = Math.min(idx0 + 1, numSamples - 1)
    const frac = srcPos - idx0
    out[i] = mono[idx0] * (1 - frac) + mono[idx1] * frac
  }

  return out
}

async function decodeWav(buffer) {
  let decoded
  try {
    decoded = await wav.decode(buffer)
  } catch {
    throw transcriptionError('Could not read this WAV file — it may be corrupted.', 'DECODE_ERROR', 422)
  }
  if (!decoded.channelData?.[0]?.length) {
    throw transcriptionError('This audio file appears to be empty.', 'EMPTY_AUDIO', 422)
  }
  return { channelData: decoded.channelData, sampleRate: decoded.sampleRate }
}

async function decodeMp3(buffer) {
  const decoder = new MPEGDecoder()
  try {
    await decoder.ready
    const { channelData, sampleRate, errors } = decoder.decode(new Uint8Array(buffer))

    if (!channelData?.[0]?.length) {
      // Distinguishes "decoder ran but found no audio frames" (a
      // genuinely empty/non-MP3 file) from a thrown exception below —
      // both are real failure states, never silently treated as success.
      const reason = errors?.length ? 'This file could not be decoded as MP3.' : 'This audio file appears to be empty.'
      throw transcriptionError(reason, errors?.length ? 'DECODE_ERROR' : 'EMPTY_AUDIO', 422)
    }

    return { channelData, sampleRate }
  } catch (err) {
    if (err.code) throw err // already typed above
    throw transcriptionError('Could not read this MP3 file — it may be corrupted.', 'DECODE_ERROR', 422)
  } finally {
    decoder.free()
  }
}

/**
 * Lazy singleton — the ASR pipeline (loading Whisper's ~40MB of ONNX
 * weights, one-time download + cache, per file-header comment above)
 * only ever gets built once per server process and reused across every
 * transcription, not once per request. Mirrors getClient()'s lazy-init
 * pattern in embedding-service.js.
 */
let asrPipelinePromise = null
async function getAsrPipeline() {
  if (!asrPipelinePromise) {
    asrPipelinePromise = import('@xenova/transformers')
      .then(({ pipeline }) => pipeline('automatic-speech-recognition', WHISPER_MODEL))
      .catch((err) => {
        // Reset so a transient failure (e.g. a one-off network blip
        // during the first-run model download) doesn't permanently wedge
        // every future transcription attempt for the life of the process.
        asrPipelinePromise = null
        throw err
      })
  }
  return asrPipelinePromise
}

/**
 * Orchestrates the whole transcription: decode -> mono/16kHz -> bound
 * duration -> run Whisper -> normalize/cap output text. Throws a typed
 * error (err.code / err.status) on any failure — never returns
 * fabricated content.
 *
 * @param {Buffer} buffer - raw audio file bytes
 * @param {string} mimeType - already validated by isAllowedAudioType
 * @returns {Promise<{ text: string, durationSeconds: number, truncated: boolean }>}
 */
export async function transcribeAudio(buffer, mimeType) {
  const isWav = mimeType === 'audio/wav' || mimeType === 'audio/x-wav' || mimeType === 'audio/wave'
  const isMp3 = mimeType === 'audio/mpeg' || mimeType === 'audio/mp3'

  if (!isWav && !isMp3) {
    // Should not be reachable — the controller gates on
    // isAllowedAudioType() before this is ever called — but this module
    // never silently guesses a format, matching the "no fabrication"
    // rule for the actual transcript content too.
    throw transcriptionError('Unsupported audio format.', 'UNSUPPORTED_FORMAT', 422)
  }

  const { channelData, sampleRate } = isWav ? await decodeWav(buffer) : await decodeMp3(buffer)

  const fullDurationSeconds = channelData[0].length / sampleRate
  let samples = channelData
  let durationSeconds = fullDurationSeconds
  let durationTruncated = false

  if (fullDurationSeconds > MAX_AUDIO_DURATION_SECONDS) {
    const keepSamples = Math.floor(MAX_AUDIO_DURATION_SECONDS * sampleRate)
    samples = channelData.map((ch) => ch.subarray(0, keepSamples))
    durationSeconds = MAX_AUDIO_DURATION_SECONDS
    durationTruncated = true
  }

  const pcm = resampleTo16kMono(samples, sampleRate)

  let transcriber
  try {
    transcriber = await getAsrPipeline()
  } catch (err) {
    console.error('[transcription] Failed to load the Whisper model:', err)
    throw transcriptionError(
      'The transcription model could not be loaded. This can happen on first use if the ' +
        'server has no outbound internet access to download it — see transcription-service.js.',
      'MODEL_UNAVAILABLE',
      503
    )
  }

  let result
  try {
    result = await transcriber(pcm, {
      chunk_length_s: 30,
      stride_length_s: 5,
    })
  } catch (err) {
    console.error('[transcription] Whisper inference failed:', err)
    throw transcriptionError('Transcription failed for this audio file.', 'TRANSCRIPTION_FAILED', 500)
  }

  const rawText = (Array.isArray(result) ? result.map((r) => r.text).join(' ') : result?.text || '').trim()

  if (!rawText) {
    throw transcriptionError('No speech could be detected in this audio file.', 'EMPTY_TRANSCRIPT', 422)
  }

  let text = rawText.replace(/\s+/g, ' ').trim()
  let charTruncated = false
  if (text.length > MAX_TRANSCRIPT_CHARS) {
    text = text.slice(0, MAX_TRANSCRIPT_CHARS)
    charTruncated = true
  }

  return {
    text,
    durationSeconds: Math.round(fullDurationSeconds),
    truncated: durationTruncated || charTruncated,
  }
}
