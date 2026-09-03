// Standalone assertion script for Sprint 8-22's audio ingestion bug fix
// (Bug 2). Same convention as test-searxng-provider.mjs /
// test-youtube-source-service.mjs.
//
// BLOCKED IN THIS ENVIRONMENT: transcription-service.js imports
// 'wav-decoder' and 'mpg123-decoder' (npm packages), and this sandbox
// has no network egress to the npm registry, so `node_modules` could
// not be installed and this file could not actually be executed here —
// `node --check` (syntax only) is the only verification this sprint's
// environment allowed for this file. See SPRINT_8-22_FINAL_REPORT.md
// "Tests Blocked." Written so it is ready to run as-is in an
// environment with those dependencies installed.
//
// Run: node test-audio-transcription-service.mjs
import assert from 'node:assert/strict'
import { resampleTo16kMono, transcribeAudio, MAX_AUDIO_DURATION_SECONDS } from '../src/services/audio/transcription-service.js'

let passed = 0
function check(name, fn) {
  try {
    fn()
    passed++
    console.log(`  ok - ${name}`)
  } catch (err) {
    console.error(`  FAIL - ${name}`)
    console.error(err)
    process.exitCode = 1
  }
}

async function checkAsync(name, fn) {
  try {
    await fn()
    passed++
    console.log(`  ok - ${name}`)
  } catch (err) {
    console.error(`  FAIL - ${name}`)
    console.error(err)
    process.exitCode = 1
  }
}

console.log('Audio transcription — Sprint 8-22 bug-fix assertions\n')

// ---------------------------------------------------------------------
// resampleTo16kMono — pure function, no decoder/model involved. Exists
// today; re-verified here as a regression guard (no logic changes made
// to it this sprint — Bug 2's fixes are in document-processing-service.js's
// wrapper, not the decode/resample math).
// ---------------------------------------------------------------------
check('averages multi-channel audio down to mono at matching sample rate', () => {
  const left = new Float32Array([1, 1, 1, 1])
  const right = new Float32Array([-1, -1, -1, -1])
  const out = resampleTo16kMono([left, right], 16_000)
  assert.equal(out.length, 4)
  assert.ok(out.every((v) => v === 0))
})

check('passes mono audio through unchanged when already 16kHz', () => {
  const mono = new Float32Array([0.1, 0.2, 0.3])
  const out = resampleTo16kMono([mono], 16_000)
  // Compare with a tolerance: `out` is a Float32Array, so round-tripping
  // through Float32 precision (e.g. 0.1 -> 0.10000000149011612) is
  // expected and not a bug. A strict deepEqual against float64 literals
  // was a test-precision bug, not a resampleTo16kMono bug.
  const actual = Array.from(out)
  const expected = [0.1, 0.2, 0.3]
  assert.equal(actual.length, expected.length)
  actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < 1e-6, `index ${i}: ${v} !== ${expected[i]}`))
})

check('downsamples 48kHz audio to roughly a third the sample count', () => {
  const mono = new Float32Array(480) // 10ms at 48kHz
  for (let i = 0; i < mono.length; i++) mono[i] = i / mono.length
  const out = resampleTo16kMono([mono], 48_000)
  // 480 samples at 48kHz -> 16kHz should be ~160 samples (ratio 3)
  assert.ok(Math.abs(out.length - 160) <= 1, `expected ~160 samples, got ${out.length}`)
})

check('handles an empty channel without throwing', () => {
  const out = resampleTo16kMono([new Float32Array(0)], 16_000)
  assert.equal(out.length, 0)
})

// ---------------------------------------------------------------------
// transcribeAudio — format/typed-error contract. These do not reach the
// actual decoders (an unsupported mimetype is rejected before decoding
// is attempted), so they don't require wav-decoder/mpg123-decoder to
// have succeeded — only to be importable, which is what's blocked here.
// ---------------------------------------------------------------------
await checkAsync('rejects an unsupported mimetype with UNSUPPORTED_FORMAT/422 before attempting to decode', async () => {
  await assert.rejects(
    () => transcribeAudio(Buffer.from('not audio'), 'audio/ogg'),
    (err) => {
      assert.equal(err.code, 'UNSUPPORTED_FORMAT')
      assert.equal(err.status, 422)
      return true
    }
  )
})

await checkAsync('a corrupt/empty WAV buffer is rejected as a typed 422, not an uncaught throw', async () => {
  await assert.rejects(
    () => transcribeAudio(Buffer.from([0x00, 0x01, 0x02]), 'audio/wav'),
    (err) => {
      assert.ok(err.code === 'DECODE_ERROR' || err.code === 'EMPTY_AUDIO')
      assert.equal(err.status, 422)
      return true
    }
  )
})

await checkAsync('a corrupt/empty MP3 buffer is rejected as a typed 422, not an uncaught throw', async () => {
  await assert.rejects(
    () => transcribeAudio(Buffer.from([0x00, 0x01, 0x02]), 'audio/mpeg'),
    (err) => {
      assert.ok(err.code === 'DECODE_ERROR' || err.code === 'EMPTY_AUDIO')
      assert.equal(err.status, 422)
      return true
    }
  )
})

check('MAX_AUDIO_DURATION_SECONDS is a sane positive bound', () => {
  assert.ok(Number.isFinite(MAX_AUDIO_DURATION_SECONDS) && MAX_AUDIO_DURATION_SECONDS > 0)
})

console.log(`\n${passed} check(s) passed.`)
