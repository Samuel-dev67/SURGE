/**
 * Web Search Service (Sprint 8-16; provider migrated to SearXNG).
 *
 * The ONLY module permitted to call the web search provider — everything
 * downstream (research-service.js, prompt-builder.js) only ever sees the
 * normalized `{ title, url, domain, snippet }` shape this file returns,
 * regardless of which provider is behind it. Swapping providers later
 * means changing this file's internals only, same convention
 * gemini-service.js already established for the AI client. This is
 * exactly what made today's provider swap possible without touching
 * research-service.js, prompt-builder.js, the controller, the route, or
 * any frontend file.
 *
 * Provider: SearXNG (self-hosted/local instance), called via its JSON
 * search API (`GET {base}/search?q=...&format=json`). Chosen per the
 * Sprint 8-16 provider-migration brief: StudyGen AI has a strict ₹0
 * project-cost requirement, and the original Brave Search API integration
 * required a paid-tier-capable, card-registered API key. SearXNG is a
 * free/open-source metasearch engine with no API key, no account, and no
 * card requirement — reachable with the platform's native `fetch`, so
 * this migration adds zero new npm dependencies (same as the original
 * Brave integration).
 *
 * `SEARXNG_BASE_URL` defaults to `http://localhost:8080` — a local/
 * self-hosted instance a developer runs themselves (see
 * `docs/searxng-local-setup.md`), never a hardcoded public instance.
 * Public SearXNG instances are not used as a fallback: many disable the
 * JSON format or impose their own rate limits/policies, so depending on
 * one would make Web Research fragile in a way this app doesn't control.
 *
 * This module never fetches the result pages themselves — only the
 * configured SearXNG host. It doesn't visit arbitrary external URLs, so
 * the classic SSRF surface (this app fetching a user/model-influenced
 * URL) doesn't exist here. What it does do is validate every URL the
 * provider hands back before anything downstream (the prompt, the
 * Source Panel) can use it — see normalizeResult below. SearXNG's JSON
 * response is treated as untrusted external data, exactly like the
 * Brave response was: every field is validated/bounded, nothing is
 * trusted at face value.
 */

const SEARXNG_BASE_URL = (process.env.SEARXNG_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '')

// Bounded, not client-configurable beyond this ceiling — Part 11's "limit
// number of search results" — a caller may ask for fewer via `limit` but
// never more.
export const MAX_WEB_SEARCH_RESULTS = 6

// Per-provider-call budget so an upstream slowdown can't hang a chat-like
// request indefinitely — Part 3's "enforce timeouts."
const SEARCH_TIMEOUT_MS = 8000

// Sanity caps on provider-supplied text, independent of whatever the
// provider itself does — matches this app's existing "never trust a
// number/length from outside" convention (see validators.js).
const TITLE_MAX_LENGTH = 200
const SNIPPET_MAX_LENGTH = 600
const QUERY_MAX_LENGTH = 400

/**
 * True when `SEARXNG_BASE_URL` is a well-formed HTTP/HTTPS URL. Unlike
 * the old Brave integration there is no API key to check — SearXNG needs
 * none — so "configured" here just means "we have somewhere valid to
 * send the request," which is true by default (the localhost fallback
 * above) unless the operator has set the variable to something broken.
 */
export function isWebSearchConfigured() {
  try {
    const url = new URL(SEARXNG_BASE_URL)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * HTTP/HTTPS only. Explicitly rejects javascript:, data:, file:, and any
 * other scheme (Part 4's "do not allow javascript:/data:/file:/local
 * filesystem URLs/malformed URLs") — this is the one gate every result
 * URL must clear before it can reach the prompt or the frontend's Source
 * Panel link.
 */
function isSafeHttpUrl(raw) {
  let url
  try {
    url = new URL(raw)
  } catch {
    return false
  }
  return url.protocol === 'http:' || url.protocol === 'https:'
}

function normalizeUrl(raw) {
  try {
    const url = new URL(raw)
    url.hash = '' // fragments are never meaningful for a citation link
    return url.toString()
  } catch {
    return null
  }
}

function stripHtml(text) {
  return typeof text === 'string' ? text.replace(/<[^>]*>/g, '') : ''
}

/**
 * Validates and normalizes one raw provider result. Never repairs a
 * malformed entry (missing title, unsafe URL) — matching every other
 * AI/external-data validator in this app (see visual-service.js's
 * validateNode/validateEdge), a result either already satisfies the
 * shape or it's dropped, not patched up.
 *
 * SearXNG's JSON result objects use `content` for the snippet field
 * (Brave used `description`) — both are checked so this stays tolerant
 * of either shape rather than assuming every field is present.
 *
 * @returns {{ title: string, url: string, domain: string, snippet: string } | null}
 */
export function normalizeResult(raw) {
  if (!raw || typeof raw !== 'object') return null

  const rawUrl = typeof raw.url === 'string' ? raw.url.trim() : ''
  if (!rawUrl || !isSafeHttpUrl(rawUrl)) return null

  const url = normalizeUrl(rawUrl)
  if (!url) return null

  let domain
  try {
    domain = new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
  if (!domain) return null

  const title = stripHtml(raw.title).trim().slice(0, TITLE_MAX_LENGTH)
  if (!title) return null

  const snippet = stripHtml(raw.content || raw.snippet || raw.description || '').trim().slice(0, SNIPPET_MAX_LENGTH)

  return { title, url, domain, snippet }
}

/**
 * Runs one web search and returns normalized, validated, deduplicated
 * results — bounded content length, HTTP/HTTPS-only URLs, no duplicate
 * URLs (Part 4). Ranking order from the provider is preserved (Part 8's
 * "if the provider gives ranking, preserve it").
 *
 * A single call here is Part 11's "ONE search operation" per user
 * request — callers (research-service.js) call this exactly once per
 * research turn.
 *
 * @param {string} query
 * @param {object} [options]
 * @param {number} [options.limit] - defaults to MAX_WEB_SEARCH_RESULTS; never exceeds it
 * @returns {Promise<Array<{ title: string, url: string, domain: string, snippet: string }>>}
 * @throws {Error & { status: 503|502|504|400 }}
 */
export async function searchWeb(query, { limit } = {}) {
  if (typeof query !== 'string' || !query.trim()) {
    throw Object.assign(new Error('Search query is required.'), { status: 400 })
  }

  if (!isWebSearchConfigured()) {
    // Mirrors the old "missing BRAVE_SEARCH_API_KEY" guard: a clear
    // server-side configuration error, never a silent pretend-success
    // path. Here it fires only if SEARXNG_BASE_URL was explicitly set to
    // something that isn't a valid http(s) URL — the default value is
    // always valid.
    throw Object.assign(
      new Error('Web research is not configured correctly (invalid SEARXNG_BASE_URL).'),
      { status: 503 }
    )
  }

  const count = Number.isInteger(limit) && limit > 0 ? Math.min(limit, MAX_WEB_SEARCH_RESULTS) : MAX_WEB_SEARCH_RESULTS

  const requestUrl = new URL('/search', SEARXNG_BASE_URL)
  requestUrl.searchParams.set('q', query.trim().slice(0, QUERY_MAX_LENGTH))
  requestUrl.searchParams.set('format', 'json')

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS)

  let response
  try {
    response = await fetch(requestUrl, {
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    })
  } catch (err) {
    if (err.name === 'AbortError') {
      throw Object.assign(new Error('Web search timed out. Please try again.'), { status: 504 })
    }
    // Covers "connection refused" (no local SearXNG instance running)
    // and any other network-level failure reaching the configured host.
    throw Object.assign(new Error('Web search is currently unavailable.'), { status: 502 })
  } finally {
    clearTimeout(timeout)
  }

  if (!response.ok) {
    throw Object.assign(new Error('Web search is currently unavailable.'), { status: 502 })
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw Object.assign(new Error('Web search returned an unexpected response.'), { status: 502 })
  }

  // SearXNG's JSON shape is `{ results: [...] }` (Brave's was
  // `{ web: { results: [...] } }`) — adapted here rather than assumed;
  // a missing/malformed `results` array degrades to zero results
  // instead of throwing, since research-service.js already has an
  // explicit "no sources found" path (Part 15) for exactly this case.
  const rawResults = Array.isArray(payload?.results) ? payload.results : []

  const seen = new Set()
  const results = []
  for (const raw of rawResults) {
    const normalized = normalizeResult(raw)
    if (!normalized) continue
    if (seen.has(normalized.url)) continue // duplicate-URL removal (Part 4)
    seen.add(normalized.url)
    results.push(normalized)
    if (results.length >= count) break
  }

  return results
}
