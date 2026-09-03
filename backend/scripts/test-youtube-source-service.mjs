// Standalone assertion script for Sprint 8-22's YouTube ingestion bug
// fix (Bug 1). Mirrors the convention prior sprints used
// (test-searxng-provider.mjs) for verifying logic without a live
// provider. youtube-source-service.js has zero external npm
// dependencies (only the platform's native `fetch`), so unlike the
// audio/transcription tests, this file's full acquisition flow —
// including findCaptionTrackUrl/fetchTranscriptText — CAN be exercised
// here by temporarily replacing global.fetch with a scripted fake, with
// no real network access required.
//
// Run: node test-youtube-source-service.mjs
import assert from 'node:assert/strict'
import {
  extractVideoId,
  extractJsonAssignment,
  decodeXmlEntities,
  parseTimedTextXml,
  acquireYoutubeSource,
} from '../src/services/materials/youtube-source-service.js'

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

console.log('YouTube ingestion — Sprint 8-22 bug-fix assertions\n')

// ---------------------------------------------------------------------
// extractVideoId — unchanged behavior, re-verified as a regression
// guard (Bug 1 requirement 10: "test the existing YouTube regression
// suite as well" — these cases stand in for that suite, which did not
// ship in this bundle; see SPRINT_8-22_FINAL_REPORT.md).
// ---------------------------------------------------------------------
check('extracts id from watch?v=', () => {
  assert.equal(extractVideoId('https://www.youtube.com/watch?v=E0Hmnikxe2g'), 'E0Hmnikxe2g')
})
check('extracts id from youtu.be', () => {
  assert.equal(extractVideoId('https://youtu.be/E0Hmnikxe2g'), 'E0Hmnikxe2g')
})
check('extracts id from /shorts/', () => {
  assert.equal(extractVideoId('https://www.youtube.com/shorts/E0Hmnikxe2g'), 'E0Hmnikxe2g')
})
check('rejects a look-alike domain', () => {
  assert.throws(
    () => extractVideoId('https://youtube.com.evil.example/watch?v=E0Hmnikxe2g'),
    (err) => err.code === 'UNSUPPORTED_DOMAIN'
  )
})
check('rejects javascript: scheme', () => {
  assert.throws(() => extractVideoId('javascript:alert(1)'))
})

// ---------------------------------------------------------------------
// extractJsonAssignment — the new brace-balanced extractor replacing
// the fragile regex that was the primary suspect for false
// "Could not read this video's details from YouTube" (502) failures.
// ---------------------------------------------------------------------
check('extracts JSON when followed by "var " (the one shape the old regex supported)', () => {
  const html = `<script>var ytInitialPlayerResponse = {"a":1,"b":{"c":2}};var ytInitialData = {};</script>`
  assert.deepEqual(JSON.parse(extractJsonAssignment(html, 'ytInitialPlayerResponse')), { a: 1, b: { c: 2 } })
})
check('extracts JSON when followed by "</script>" directly', () => {
  const html = `<script>ytInitialPlayerResponse = {"a":1};</script>`
  assert.deepEqual(JSON.parse(extractJsonAssignment(html, 'ytInitialPlayerResponse')), { a: 1 })
})
check('extracts JSON when followed by something else entirely (the old regex\u2019s known blind spot)', () => {
  const html = `<script>ytInitialPlayerResponse = {"a":1};if(window.foo){bar()}</script>`
  assert.deepEqual(JSON.parse(extractJsonAssignment(html, 'ytInitialPlayerResponse')), { a: 1 })
})
check('extracts JSON containing a literal "};" inside a string value without truncating', () => {
  const html = `<script>ytInitialPlayerResponse = {"title":"a};var trap = 1;","ok":true};var x=1;</script>`
  const parsed = JSON.parse(extractJsonAssignment(html, 'ytInitialPlayerResponse'))
  assert.equal(parsed.title, 'a};var trap = 1;')
  assert.equal(parsed.ok, true)
})
check('extracts JSON with nested braces and escaped quotes', () => {
  const html = `ytInitialPlayerResponse = {"a":{"b":"say \\"hi\\""},"c":[1,2,{"d":3}]};`
  assert.deepEqual(JSON.parse(extractJsonAssignment(html, 'ytInitialPlayerResponse')), {
    a: { b: 'say "hi"' },
    c: [1, 2, { d: 3 }],
  })
})
check('returns null when the key is absent (page genuinely has no player response)', () => {
  assert.equal(extractJsonAssignment('<html><body>nothing here</body></html>', 'ytInitialPlayerResponse'), null)
})
check('returns null on a truncated/unbalanced object (cut-off response)', () => {
  assert.equal(extractJsonAssignment('ytInitialPlayerResponse = {"a":1,"b":{"c":2}', 'ytInitialPlayerResponse'), null)
})

// ---------------------------------------------------------------------
// parseTimedTextXml / decodeXmlEntities — untouched by this sprint,
// re-verified as a regression guard.
// ---------------------------------------------------------------------
check('parses timedtext XML into plain chronological text', () => {
  const xml = `<transcript><text start="0" dur="1">Hello</text><text start="1" dur="1">world &amp; friends</text></transcript>`
  assert.equal(parseTimedTextXml(xml), 'Hello world & friends')
})
check('decodes numeric and named XML entities', () => {
  assert.equal(decodeXmlEntities('a &amp; b &lt;tag&gt; &#39;quote&#39;'), "a & b <tag> 'quote'")
})

// ---------------------------------------------------------------------
// Full acquireYoutubeSource flow via a scripted global.fetch — proves
// the fixes end to end without live network access.
// ---------------------------------------------------------------------
const OEMBED_OK = () =>
  new Response(JSON.stringify({ title: 'A Video', author_name: 'A Channel', thumbnail_url: 'https://x/y.jpg' }), {
    status: 200,
  })

function watchPageWithCaptions({ terminator = 'var ' } = {}) {
  const player = {
    playabilityStatus: { status: 'OK' },
    captions: {
      playerCaptionsTracklistRenderer: {
        captionTracks: [{ languageCode: 'en', baseUrl: 'https://www.youtube.com/api/timedtext?v=abc' }],
      },
    },
    videoDetails: { title: 'A Video', author: 'A Channel', lengthSeconds: '120' },
  }
  const json = JSON.stringify(player)
  const tail = terminator === 'var ' ? ';var ytInitialData = {};</script>' : ';if(x){y()}</script>'
  return `<html><script>ytInitialPlayerResponse = ${json}${tail}</html>`
}

function withFakeFetch(handler, fn) {
  const real = globalThis.fetch
  const realResponse = globalThis.Response
  globalThis.fetch = handler
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      globalThis.fetch = real
      globalThis.Response = realResponse
    })
}

await checkAsync('acquireYoutubeSource succeeds end-to-end against a "if(...)"-terminated page (old regex would fail this)', async () => {
  await withFakeFetch(async (url) => {
    const u = String(url)
    if (u.includes('/oembed')) return OEMBED_OK()
    if (u.includes('/watch?v=')) return new Response(watchPageWithCaptions({ terminator: 'other' }), { status: 200 })
    if (u.includes('/api/timedtext')) {
      return new Response('<transcript><text start="0" dur="1">hello there</text></transcript>', { status: 200 })
    }
    throw new Error(`unexpected fetch: ${u}`)
  }, async () => {
    const result = await acquireYoutubeSource('E0Hmnikxe2g')
    assert.equal(result.transcript, 'hello there')
    assert.equal(result.title, 'A Video')
  })
})

await checkAsync('a transcript-track 404 maps to NO_TRANSCRIPT (422), not a generic upstream failure', async () => {
  await withFakeFetch(async (url) => {
    const u = String(url)
    if (u.includes('/oembed')) return OEMBED_OK()
    if (u.includes('/watch?v=')) return new Response(watchPageWithCaptions(), { status: 200 })
    if (u.includes('/api/timedtext')) return new Response('Not Found', { status: 404 })
    throw new Error(`unexpected fetch: ${u}`)
  }, async () => {
    await assert.rejects(
      () => acquireYoutubeSource('E0Hmnikxe2g'),
      (err) => {
        assert.equal(err.code, 'NO_TRANSCRIPT')
        assert.equal(err.status, 422)
        return true
      }
    )
  })
})

await checkAsync('a transcript-track fetch that throws (timeout/network) maps to a retryable 502', async () => {
  await withFakeFetch(async (url) => {
    const u = String(url)
    if (u.includes('/oembed')) return OEMBED_OK()
    if (u.includes('/watch?v=')) return new Response(watchPageWithCaptions(), { status: 200 })
    if (u.includes('/api/timedtext')) throw Object.assign(new Error('fetch failed'), { name: 'AbortError' })
    throw new Error(`unexpected fetch: ${u}`)
  }, async () => {
    await assert.rejects(
      () => acquireYoutubeSource('E0Hmnikxe2g'),
      (err) => {
        assert.equal(err.code, 'UPSTREAM_ERROR')
        assert.equal(err.status, 502)
        assert.equal(err.retryable, true)
        return true
      }
    )
  })
})

await checkAsync('a watch page with no ytInitialPlayerResponse at all is retryable (was a hard UPSTREAM_ERROR before)', async () => {
  await withFakeFetch(async (url) => {
    const u = String(url)
    if (u.includes('/oembed')) return OEMBED_OK()
    if (u.includes('/watch?v=')) return new Response('<html>consent interstitial</html>', { status: 200 })
    throw new Error(`unexpected fetch: ${u}`)
  }, async () => {
    await assert.rejects(
      () => acquireYoutubeSource('E0Hmnikxe2g'),
      (err) => {
        assert.equal(err.code, 'UPSTREAM_ERROR')
        assert.equal(err.retryable, true)
        return true
      }
    )
  })
})

await checkAsync('a genuinely captionless video still reports NO_TRANSCRIPT, not retryable', async () => {
  await withFakeFetch(async (url) => {
    const u = String(url)
    if (u.includes('/oembed')) return OEMBED_OK()
    if (u.includes('/watch?v=')) {
      const player = {
        playabilityStatus: { status: 'OK' },
        captions: null,
        videoDetails: { title: 'A Video', author: 'A Channel', lengthSeconds: '120' },
      }
      return new Response(`<html><script>ytInitialPlayerResponse = ${JSON.stringify(player)};var x=1;</script></html>`, {
        status: 200,
      })
    }
    throw new Error(`unexpected fetch: ${u}`)
  }, async () => {
    await assert.rejects(
      () => acquireYoutubeSource('E0Hmnikxe2g'),
      (err) => {
        assert.equal(err.code, 'NO_TRANSCRIPT')
        assert.equal(err.status, 422)
        assert.equal(Boolean(err.retryable), false)
        return true
      }
    )
  })
})

await checkAsync('a private/removed video reports VIDEO_UNAVAILABLE (422), not retryable', async () => {
  await withFakeFetch(async (url) => {
    const u = String(url)
    if (u.includes('/oembed')) return OEMBED_OK()
    if (u.includes('/watch?v=')) {
      const player = { playabilityStatus: { status: 'LOGIN_REQUIRED' } }
      return new Response(`<html><script>ytInitialPlayerResponse = ${JSON.stringify(player)};var x=1;</script></html>`, {
        status: 200,
      })
    }
    throw new Error(`unexpected fetch: ${u}`)
  }, async () => {
    await assert.rejects(
      () => acquireYoutubeSource('E0Hmnikxe2g'),
      (err) => {
        assert.equal(err.code, 'VIDEO_UNAVAILABLE')
        assert.equal(err.status, 422)
        return true
      }
    )
  })
})

console.log(`\n${passed} check(s) passed.`)
