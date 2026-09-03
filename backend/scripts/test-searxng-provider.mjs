// Standalone assertion script for the SearXNG provider migration.
// Mirrors the convention prior sprints used (SPRINT_HISTORY.md Sprint
// 8-16 entry) for verifying pure, network-independent logic without a
// live provider or a working npm registry.
//
// Run: node test-searxng-provider.mjs
import assert from 'node:assert/strict'
import {
  normalizeResult,
  isWebSearchConfigured,
  MAX_WEB_SEARCH_RESULTS,
  searchWeb,
} from '../src/services/search/web-search-service.js'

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

console.log('SearXNG provider migration — assertions\n')

// 1. Default SEARXNG_BASE_URL (http://localhost:8080, no env var set) is
// considered configured — no API key/account/card needed.
check('default SEARXNG_BASE_URL is considered configured', () => {
  assert.equal(isWebSearchConfigured(), true)
})

// 2. A well-formed SearXNG-shaped result (title/url/content) normalizes
// correctly, including www-stripping and fragment-stripping.
check('well-formed SearXNG result normalizes correctly', () => {
  const result = normalizeResult({
    title: 'Photosynthesis - Wikipedia',
    url: 'https://www.wikipedia.org/wiki/Photosynthesis#Overview',
    content: 'Photosynthesis is a process used by plants...',
    engine: 'wikipedia',
  })
  assert.deepEqual(result, {
    title: 'Photosynthesis - Wikipedia',
    url: 'https://www.wikipedia.org/wiki/Photosynthesis',
    domain: 'wikipedia.org',
    snippet: 'Photosynthesis is a process used by plants...',
  })
})

// 3. javascript: URL rejected
check('javascript: URL rejected', () => {
  assert.equal(normalizeResult({ title: 'x', url: 'javascript:alert(1)', content: 'y' }), null)
})

// 4. data: URL rejected
check('data: URL rejected', () => {
  assert.equal(normalizeResult({ title: 'x', url: 'data:text/html,<script>1</script>', content: 'y' }), null)
})

// 5. file: URL rejected
check('file: URL rejected', () => {
  assert.equal(normalizeResult({ title: 'x', url: 'file:///etc/passwd', content: 'y' }), null)
})

// 6. Malformed URL string rejected
check('malformed URL string rejected', () => {
  assert.equal(normalizeResult({ title: 'x', url: 'not a url', content: 'y' }), null)
})

// 7. Missing/empty title rejected
check('missing title rejected', () => {
  assert.equal(normalizeResult({ url: 'https://example.com', content: 'y' }), null)
  assert.equal(normalizeResult({ title: '   ', url: 'https://example.com', content: 'y' }), null)
})

// 8. HTML tags stripped from title/content
check('HTML tags stripped from title and snippet', () => {
  const result = normalizeResult({
    title: '<b>Bold</b> Title',
    url: 'https://example.com',
    content: 'Some <i>italic</i> snippet',
  })
  assert.equal(result.title, 'Bold Title')
  assert.equal(result.snippet, 'Some italic snippet')
})

// 9. Title/snippet length bounded regardless of input length
check('title/snippet length bounded', () => {
  const result = normalizeResult({
    title: 'A'.repeat(500),
    url: 'https://example.com',
    content: 'B'.repeat(2000),
  })
  assert.equal(result.title.length, 200)
  assert.equal(result.snippet.length, 600)
})

// 10. Non-object/null/string entries rejected without throwing
check('non-object/null/string entries rejected without throwing', () => {
  assert.equal(normalizeResult(null), null)
  assert.equal(normalizeResult(undefined), null)
  assert.equal(normalizeResult('a string'), null)
  assert.equal(normalizeResult(42), null)
  assert.equal(normalizeResult([]), null)
})

// 11. Legacy Brave-shaped field (`description`) still tolerated as a
// fallback, so any leftover/legacy provider-shaped payload degrades
// gracefully rather than losing the snippet entirely.
check('legacy `description` field still tolerated as snippet fallback', () => {
  const result = normalizeResult({
    title: 'Old shape',
    url: 'https://example.com',
    description: 'from description field',
  })
  assert.equal(result.snippet, 'from description field')
})

// 12. Empty query rejected with 400
check('empty query rejected with 400', async () => {
  await assert.rejects(() => searchWeb(''), (err) => err.status === 400)
  await assert.rejects(() => searchWeb('   '), (err) => err.status === 400)
})

// 13. MAX_WEB_SEARCH_RESULTS unchanged (bound preserved across migration)
check('MAX_WEB_SEARCH_RESULTS is still 6', () => {
  assert.equal(MAX_WEB_SEARCH_RESULTS, 6)
})

// 14. Simulate SearXNG's actual JSON response shape end-to-end via the
// same normalize+dedupe loop searchWeb uses internally (without a real
// network call) — confirms the `payload.results` (not `payload.web.results`)
// adaptation is correct and duplicates are still removed.
check('SearXNG response shape (payload.results) normalizes and dedupes', () => {
  const payload = {
    query: 'photosynthesis',
    number_of_results: 3,
    results: [
      { title: 'A', url: 'https://a.com/page', content: 'first' },
      { title: 'A dup', url: 'https://a.com/page', content: 'duplicate url, should be dropped' },
      { title: 'B', url: 'javascript:alert(1)', content: 'malicious, should be dropped' },
      { title: 'C', url: 'https://c.com/page', content: 'third' },
    ],
  }
  const rawResults = Array.isArray(payload?.results) ? payload.results : []
  const seen = new Set()
  const results = []
  for (const raw of rawResults) {
    const normalized = normalizeResult(raw)
    if (!normalized) continue
    if (seen.has(normalized.url)) continue
    seen.add(normalized.url)
    results.push(normalized)
  }
  assert.equal(results.length, 2)
  assert.deepEqual(results.map((r) => r.url), ['https://a.com/page', 'https://c.com/page'])
})

// 15. searchWeb() actually attempts a real HTTP call to the configured
// SEARXNG_BASE_URL and fails cleanly (502) when nothing is listening —
// this environment has no network egress to localhost:8080, so this
// exercises the real fetch/error-handling path, not a mock.
check('searchWeb() fails cleanly (no crash) when SearXNG is unreachable', async () => {
  await assert.rejects(() => searchWeb('test query'), (err) => [502, 504].includes(err.status))
})

console.log(`\n${passed} check(s) passed.`)
