import { alphanumericRatio, hasRealWord } from './text-quality.js'

// Line-level filtering of obvious OCR noise (diagram borders, axis
// ticks, table gridlines, arrow/leader-line artifacts). This is NOT
// spell-correction: it never edits, reorders, or "fixes" a word — it
// only ever removes a whole line, and only when that line both (a)
// looks structurally like symbol noise and (b) contains no recognizable
// word. Tesseract's own per-line confidence is used only as a secondary
// signal to catch borderline noise lines; confidence alone is never
// sufficient to drop a line, so a real (if garbled or misspelled) word
// is always kept regardless of how low its confidence is. This is what
// keeps academic terminology intact without hardcoding any term list —
// the check is about line *shape*, not vocabulary.
const LINE_LOW_CONFIDENCE = 40 // Tesseract's 0–100 scale
const LINE_LOW_CONFIDENCE_ALNUM_CEILING = 0.6

function isNoiseLine(text, confidence) {
  const trimmed = (text || '').trim()
  if (!trimmed) return true

  if (hasRealWord(trimmed)) return false // never drop a line containing a real word

  const ratio = alphanumericRatio(trimmed)
  if (ratio < 0.3) return true // symbol-heavy noise, independent of confidence

  if (confidence !== undefined && confidence < LINE_LOW_CONFIDENCE && ratio < LINE_LOW_CONFIDENCE_ALNUM_CEILING) {
    return true
  }

  return false
}

function extractLines(page) {
  const lines = []
  for (const block of page?.blocks || []) {
    for (const paragraph of block?.paragraphs || []) {
      for (const line of paragraph?.lines || []) {
        lines.push({ text: line?.text || '', confidence: line?.confidence })
      }
    }
  }
  return lines
}

/**
 * Cleans one page's OCR result down to its non-noise lines.
 *
 * Prefers Tesseract's structured block/paragraph/line data (confidence
 * available per line) when present. If that structure isn't present —
 * different tesseract.js version, or the page simply produced none —
 * falls back to filtering the plain `page.text` output line-by-line
 * without confidence, so a noise-filtering pass still happens either
 * way rather than silently skipping it.
 *
 * @param {{ text?: string, blocks?: unknown[] }} page - a tesseract.js recognize() result's `data`
 * @returns {string}
 */
export function cleanPageText(page) {
  const lines = extractLines(page)

  if (lines.length === 0) {
    return (page?.text || '')
      .split('\n')
      .filter((line) => !isNoiseLine(line, undefined))
      .join('\n')
      .trim()
  }

  return lines
    .filter((line) => !isNoiseLine(line.text, line.confidence))
    .map((line) => line.text.trim())
    .join('\n')
    .trim()
}
