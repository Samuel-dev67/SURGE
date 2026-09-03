/**
 * Faithful normalization only. This never rewrites, summarizes, or
 * alters the meaning of extracted text — it only cleans up mechanical
 * noise (inconsistent line endings, trailing whitespace, excessive blank
 * lines) so the result is predictable input for future chunking.
 */
export function normalizeText(text) {
  if (!text) return ''

  return text
    .replace(/\r\n/g, '\n') // normalize Windows line endings
    .replace(/\r/g, '\n') // normalize old Mac line endings
    .replace(/[ \t]+\n/g, '\n') // strip trailing whitespace per line
    .replace(/\n{3,}/g, '\n\n') // collapse 3+ blank lines to a single paragraph break
    .replace(/[ \t]{2,}/g, ' ') // collapse repeated spaces/tabs within a line
    .trim()
}
