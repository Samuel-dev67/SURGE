/**
 * YouTube Source Service (Sprint 8-18).
 *
 * The ONLY module permitted to talk to YouTube — everything downstream
 * (materials-service.js, the controller) only ever sees this module's
 * normalized `{ videoId, title, author, durationSeconds, thumbnailUrl,
 * transcript }` shape. Same "one adapter module per external provider"
 * convention web-search-service.js established for SearXNG in Sprint
 * 8-16.
 *
 * No API key, no paid provider — matches the project's ₹0 constraint.
 * Uses only the platform's native `fetch`:
 *   - YouTube's public oEmbed endpoint for title/author/thumbnail
 *     (https://www.youtube.com/oembed — no key, no quota, documented
 *     public endpoint).
 *   - The video's own public timed-text caption track for the
 *     transcript, when the uploader has captions (manual or
 *     auto-generated) available.
 *
 * SSRF note: this module NEVER fetches the user-supplied URL directly.
 * extractVideoId() below is the only thing that looks at the raw input,
 * and it only ever extracts an 11-character videoId matching
 * /^[a-zA-Z0-9_-]{11}$/. Every fetch() call in this file targets a URL
 * this module builds itself from that validated id, pointed at a fixed
 * allow-listed YouTube host — so even a maliciously crafted input URL
 * can never cause this module to fetch an attacker-controlled endpoint.
 *
 * Never fabricates content: if a transcript genuinely isn't available
 * (no captions, private/deleted video, provider failure), this throws a
 * typed error (see the *_ERROR codes below) rather than inventing text.
 */

const ALLOWED_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'])

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/

const METADATA_TIMEOUT_MS = 8000
const PAGE_TIMEOUT_MS = 12000
const TRANSCRIPT_TIMEOUT_MS = 12000

// Sanity ceiling on stored transcript text, independent of whatever
// YouTube itself returns — matches this app's existing "never trust a
// length from outside" convention (validators.js). A transcript this
// long (~roughly a 10+ hour lecture) is truncated, never rejected
// outright, so the student still gets a usable (if partial) material.
export const MAX_TRANSCRIPT_CHARS = 500_000

function fetchError(message, code, status, extra) {
  return Object.assign(new Error(message), { code, status, ...extra })
}

async function fetchWithTimeout(url, { timeoutMs, headers } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { signal: controller.signal, headers, redirect: 'follow' })
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Sprint 8-22 bug fix. Headers sent on every request this module makes
 * to a YouTube-owned host (the watch page AND the caption/timedtext
 * track — previously only the watch page sent a User-Agent, which was
 * an unintentional inconsistency, not a deliberate choice).
 *
 * Root-cause context (see SPRINT_8-22_FINAL_REPORT.md "Bug 1" for the
 * full trace): a server-side request with no User-Agent, or one coming
 * from a datacenter IP that YouTube's consent-wall logic treats as
 * EU/UK, is frequently served a reduced page (no `ytInitialPlayerResponse`
 * at all) or a slow/blocked response on caption-track hosts — not
 * because the video lacks a transcript, but because the request itself
 * looks unlike a real browser. A standard desktop User-Agent plus a
 * pre-accepted consent cookie (a public, well-documented workaround —
 * no account, no key) makes this module's requests behave like a
 * consent-accepted browser instead of an anonymous bot, for every
 * request this module makes, not just the watch page.
 */
function youtubeRequestHeaders() {
  return {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    'Accept-Language': 'en-US,en;q=0.9',
    // Pre-accepts the EU/UK cookie-consent interstitial so a server-side
    // request gets the real page content instead of a consent page that
    // has no ytInitialPlayerResponse (or one with captions stripped).
    Cookie: 'CONSENT=YES+1',
  }
}

/**
 * Scans `html` for `const|var|let <key> = { ... };` and returns the
 * `{ ... }` object text using a brace-depth scan (respecting quoted
 * strings and escape sequences), rather than a regex that assumes what
 * comes immediately after the closing brace.
 *
 * Sprint 8-22 bug fix: the previous implementation used
 * `/ytInitialPlayerResponse\s*=\s*(\{.+?\})\s*;\s*(?:var |<\/script>)/`,
 * which only matched when the JSON was immediately followed by `var `
 * or `</script>`. YouTube's actual output varies (e.g. is sometimes
 * followed by another statement, a different variable declarator, or
 * differs by A/B cohort) — any variation broke the whole match and
 * produced a false "Could not read this video's details from YouTube"
 * (UPSTREAM_ERROR), even when the page genuinely contained a usable
 * player response. A brace-balanced scan has no assumption about what
 * follows the object literal, so it isn't tied to one specific page
 * shape.
 *
 * @param {string} html
 * @param {string} key
 * @returns {string|null} the raw `{...}` text, or null if not found
 */
export function extractJsonAssignment(html, key) {
  const marker = new RegExp(`(?:var|let|const)?\\s*${key}\\s*=\\s*`)
  const markerMatch = marker.exec(html)
  if (!markerMatch) return null

  let i = markerMatch.index + markerMatch[0].length
  if (html[i] !== '{') return null

  let depth = 0
  let inString = false
  let quoteChar = null
  const start = i

  for (; i < html.length; i++) {
    const ch = html[i]

    if (inString) {
      if (ch === '\\') {
        i++ // skip the escaped character
      } else if (ch === quoteChar) {
        inString = false
      }
      continue
    }

    if (ch === '"' || ch === "'") {
      inString = true
      quoteChar = ch
      continue
    }

    if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) return html.slice(start, i + 1)
    }
  }

  return null // never balanced — truncated/malformed page
}

/**
 * Strict server-side URL validation + stable video id extraction.
 * Never trusts the frontend's notion of "this is a YouTube URL" — this
 * is the only gate that matters.
 *
 * Rejects: non-http(s) schemes (javascript:, data:, file:, ...),
 * malformed URLs, any host not in ALLOWED_HOSTS (including look-alike
 * hosts like "youtube.com.evil.example" — hostname is checked for exact
 * match, never `.includes()`/`.endsWith()`), and any recognized YouTube
 * URL shape that doesn't resolve to a well-formed 11-character id.
 *
 * Supports: watch?v=, youtu.be/<id>, /shorts/<id>, /embed/<id>, /live/<id>.
 *
 * @param {string} rawUrl
 * @returns {string} the 11-character video id
 */
export function extractVideoId(rawUrl) {
  let url
  try {
    url = new URL(rawUrl)
  } catch {
    throw fetchError('That URL could not be parsed.', 'INVALID_URL', 400)
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw fetchError('Only http/https YouTube URLs are supported.', 'INVALID_URL', 400)
  }

  const host = url.hostname.toLowerCase()
  if (!ALLOWED_HOSTS.has(host)) {
    throw fetchError('That URL is not a recognized YouTube URL.', 'UNSUPPORTED_DOMAIN', 400)
  }

  let candidate = null

  if (host === 'youtu.be') {
    candidate = url.pathname.split('/').filter(Boolean)[0]
  } else if (url.pathname === '/watch') {
    candidate = url.searchParams.get('v')
  } else {
    const segments = url.pathname.split('/').filter(Boolean)
    const prefixIdx = segments.findIndex((s) => s === 'shorts' || s === 'embed' || s === 'live')
    if (prefixIdx !== -1 && segments[prefixIdx + 1]) candidate = segments[prefixIdx + 1]
  }

  if (!candidate || !VIDEO_ID_RE.test(candidate)) {
    throw fetchError('Could not find a valid YouTube video id in that URL.', 'INVALID_URL', 400)
  }

  return candidate
}

/**
 * The canonical URL this module ever fetches for a given id — every
 * caller below builds URLs strictly from this, never from the user's
 * raw input (see the SSRF note in the file header).
 */
function canonicalWatchUrl(videoId) {
  return `https://www.youtube.com/watch?v=${videoId}`
}

/**
 * Title/author/thumbnail via oEmbed. Best-effort: a failure here (rate
 * limited, transient network issue) degrades to nulls rather than
 * failing the whole import — a transcript with no title is still a
 * usable material; a title with no transcript is not.
 */
async function fetchOEmbedMetadata(videoId) {
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      canonicalWatchUrl(videoId)
    )}&format=json`
    const res = await fetchWithTimeout(oembedUrl, { timeoutMs: METADATA_TIMEOUT_MS })
    if (!res.ok) return { title: null, author: null, thumbnailUrl: null }

    const data = await res.json()
    return {
      title: typeof data.title === 'string' ? data.title.slice(0, 300) : null,
      author: typeof data.author_name === 'string' ? data.author_name.slice(0, 200) : null,
      thumbnailUrl: typeof data.thumbnail_url === 'string' ? data.thumbnail_url : null,
    }
  } catch {
    return { title: null, author: null, thumbnailUrl: null }
  }
}

// Exported (not just internal) so parseTimedTextXml's untrusted-input
// handling — HTML-tag stripping, entity decoding, empty-result detection
// — can be unit tested directly against crafted transcript XML without
// a live network call. Never used to render markup; the resulting plain
// text still goes through the existing prompt-injection wrapping in
// prompt-builder.js (excerpts are always "untrusted reference data,"
// same as any other material's extracted_text) once it reaches the RAG
// pipeline as a regular chunk.
export function decodeXmlEntities(text) {
  return text
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

/**
 * Parses YouTube's timedtext XML caption format
 * (`<text start="..." dur="...">segment</text>` ...) into plain,
 * chronological transcript text. Deliberately minimal — this is a
 * transcript for RAG/study purposes, not a subtitle player, so
 * timestamps aren't retained as structured data (see the file-level
 * comment on not fabricating a "citation location" the pipeline doesn't
 * actually support yet).
 */
export function parseTimedTextXml(xml) {
  const segments = [...xml.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)].map((m) =>
    decodeXmlEntities(m[1].replace(/<[^>]+>/g, '')).trim()
  )
  return segments.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
}

/**
 * Fetches the watch page and pulls the caption track list out of
 * ytInitialPlayerResponse. Distinguishes "video genuinely has no
 * captions" from "video is private/deleted/unplayable" so the caller can
 * give an accurate, non-fabricated error either way.
 */
async function findCaptionTrackUrl(videoId) {
  let res
  try {
    res = await fetchWithTimeout(canonicalWatchUrl(videoId), {
      timeoutMs: PAGE_TIMEOUT_MS,
      headers: youtubeRequestHeaders(),
    })
  } catch (err) {
    // AbortError (timeout) vs a network-level failure (DNS/connection
    // reset) are both "we couldn't complete the request", but a timeout
    // specifically means the request may simply need retrying, not that
    // anything is wrong with the video — surfaced via retryable so the
    // frontend can say so (requirement 7).
    const timedOut = err?.name === 'AbortError'
    throw fetchError(
      timedOut
        ? 'YouTube took too long to respond. Please try again.'
        : 'Could not reach YouTube to import this video.',
      'UPSTREAM_ERROR',
      502,
      { retryable: true }
    )
  }

  if (!res.ok) {
    // A 429 specifically means "rate limited," which is unambiguously
    // worth retrying later; other non-ok statuses on the watch page
    // itself (5xx, or an unexpected 4xx) are also transient/provider-
    // side, since a genuinely bad video id was already rejected by
    // extractVideoId before this function is ever called.
    throw fetchError('Could not reach YouTube to import this video.', 'UPSTREAM_ERROR', 502, {
      retryable: true,
    })
  }

  const html = await res.text()

  const jsonText = extractJsonAssignment(html, 'ytInitialPlayerResponse')
  if (!jsonText) {
    // Page shape YouTube didn't hand us the player response at all —
    // treat as an upstream issue, not "no captions", since we can't
    // tell playability either. This can genuinely be a transient page
    // variant (e.g. a consent/interstitial page slipping through), so
    // it's marked retryable rather than a hard failure.
    throw fetchError('Could not read this video\u2019s details from YouTube.', 'UPSTREAM_ERROR', 502, {
      retryable: true,
    })
  }

  let playerResponse
  try {
    playerResponse = JSON.parse(jsonText)
  } catch {
    throw fetchError('Could not read this video\u2019s details from YouTube.', 'UPSTREAM_ERROR', 502, {
      retryable: true,
    })
  }

  const status = playerResponse?.playabilityStatus?.status
  if (status && status !== 'OK') {
    // LOGIN_REQUIRED (private), ERROR (deleted/invalid), UNPLAYABLE, etc.
    throw fetchError(
      'This video is unavailable, private, or has been removed.',
      'VIDEO_UNAVAILABLE',
      422
    )
  }

  const tracks = playerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks
  if (!Array.isArray(tracks) || tracks.length === 0) {
    throw fetchError('This video does not have captions/transcript available.', 'NO_TRANSCRIPT', 422)
  }

  const preferred =
    tracks.find((t) => (t.languageCode || '').toLowerCase().startsWith('en')) || tracks[0]

  if (!preferred?.baseUrl) {
    throw fetchError('This video does not have captions/transcript available.', 'NO_TRANSCRIPT', 422)
  }

  const trackUrl = new URL(preferred.baseUrl)
  if (!ALLOWED_HOSTS.has(trackUrl.hostname.toLowerCase()) && trackUrl.hostname.toLowerCase() !== 'video.google.com') {
    // Defense in depth: caption track URLs are always on a Google/
    // YouTube-owned host in practice. If that ever isn't true, refuse
    // to fetch it rather than trusting an arbitrary host pulled out of
    // page content.
    throw fetchError('Could not read this video\u2019s transcript.', 'UPSTREAM_ERROR', 502)
  }

  return {
    trackUrl: trackUrl.toString(),
    duration: Number(playerResponse?.videoDetails?.lengthSeconds) || null,
    title: playerResponse?.videoDetails?.title || null,
    author: playerResponse?.videoDetails?.author || null,
  }
}

async function fetchTranscriptText(trackUrl) {
  let res
  try {
    // Sprint 8-22 bug fix: this request previously sent NO headers at
    // all (unlike the watch-page fetch above), which is very likely the
    // primary cause of the "Could not download this video's transcript"
    // 502s reported in Sprint 8-22's bug report — a request with no
    // User-Agent to a Google-owned CDN host is materially more likely to
    // be throttled/blocked/left hanging (matching the ~12s-timeout 502
    // in the reported backend logs) than one that looks like a real
    // browser. See youtubeRequestHeaders() above.
    res = await fetchWithTimeout(trackUrl, {
      timeoutMs: TRANSCRIPT_TIMEOUT_MS,
      headers: youtubeRequestHeaders(),
    })
  } catch (err) {
    const timedOut = err?.name === 'AbortError'
    throw fetchError(
      timedOut
        ? 'YouTube took too long to send this video\u2019s transcript. Please try again.'
        : 'Could not download this video\u2019s transcript.',
      'UPSTREAM_ERROR',
      502,
      { retryable: true }
    )
  }

  if (res.status === 404 || res.status === 403) {
    // The track URL we just extracted from the watch page returned "not
    // found"/"forbidden" for the track itself — in practice this means
    // the caption track listed is stale, restricted, or was pulled
    // between page load and this fetch, not a transient network issue.
    // Distinct from other non-ok statuses below, which are genuinely
    // upstream/transient.
    throw fetchError('This video\u2019s transcript could not be retrieved.', 'NO_TRANSCRIPT', 422)
  }

  if (!res.ok) {
    throw fetchError('Could not download this video\u2019s transcript.', 'UPSTREAM_ERROR', 502, {
      retryable: true,
    })
  }

  const xml = await res.text()
  const text = parseTimedTextXml(xml)

  if (!text) {
    throw fetchError('This video\u2019s transcript is empty.', 'NO_TRANSCRIPT', 422)
  }

  let truncated = false
  let finalText = text
  if (finalText.length > MAX_TRANSCRIPT_CHARS) {
    finalText = finalText.slice(0, MAX_TRANSCRIPT_CHARS)
    truncated = true
  }

  return { text: finalText, truncated }
}

/**
 * Orchestrates the whole acquisition: validate/extract id (caller does
 * this — see extractVideoId), fetch metadata, locate + fetch the
 * transcript. Throws a typed error (err.code / err.status) on any
 * failure — never returns fabricated content.
 *
 * @param {string} videoId - already-validated 11-char id
 */
export async function acquireYoutubeSource(videoId) {
  const [oembed, captionInfo] = await Promise.all([
    fetchOEmbedMetadata(videoId),
    findCaptionTrackUrl(videoId),
  ])

  const { text, truncated } = await fetchTranscriptText(captionInfo.trackUrl)

  return {
    videoId,
    title: oembed.title || captionInfo.title || null,
    author: oembed.author || captionInfo.author || null,
    thumbnailUrl: oembed.thumbnailUrl || null,
    durationSeconds: captionInfo.duration,
    transcript: text,
    transcriptTruncated: truncated,
  }
}
