// Shared, purely structural text-quality heuristics — character-shape
// and word-shape only, no vocabulary or dictionary of any kind. Used by
// pdf-parser.js (deciding whether the native text layer is usable or
// needs the OCR fallback) and pdf-ocr-fallback.js (filtering obvious
// noise lines out of OCR output). Being structural rather than
// word-list-based is what lets both callers generalize to any subject
// matter/terminology instead of only recognizing specific known words.

export function alphanumericRatio(text) {
  if (!text) return 0
  const count = (text.match(/[a-zA-Z0-9\s]/g) || []).length
  return count / text.length
}

export function realWordRatio(text) {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length === 0) return 0
  const realWordCount = words.filter((w) => /^[A-Za-z]{3,}$/.test(w)).length
  return realWordCount / words.length
}

export function hasRealWord(text) {
  return /[A-Za-z]{3,}/.test(text)
}
