import { PDFParse } from 'pdf-parse'
import { normalizeText } from '../text-normalizer.js'
import { ocrPdfPages } from './pdf-ocr-fallback.js'
import { alphanumericRatio, realWordRatio } from './text-quality.js'

// pdf-parse inserts "-- N of M --" page-boundary markers even for pages
// with zero real text, so checking raw text for emptiness/quality isn't
// enough on its own — strip these before judging content.
const PAGE_MARKER_RE = /--\s*\d+\s*of\s*\d+\s*--/g

function stripPageMarkers(text) {
  return text.replace(PAGE_MARKER_RE, ' ')
}

// Detects text that pdf-parse "successfully" extracted a non-empty
// string for, but which isn't real prose — the classic symptom of a PDF
// whose fonts are embedded/subsetted without a valid ToUnicode CMap. In
// that case the raw character codes get mapped through the font's
// internal glyph encoding instead of Unicode, producing runs of
// unrelated symbols and punctuation rather than any decoding error, so
// nothing in pdf-parse's own API surfaces this as a failure — it has to
// be detected from the shape of the result. Thresholds are deliberately
// loose: a false positive just costs one extra OCR pass, a false
// negative lets garbage reach embeddings, so this errs toward OCR.
const MIN_ALPHANUMERIC_RATIO = 0.55
const MIN_REAL_WORD_RATIO = 0.15

function looksLikeGarbledText(rawText) {
  const text = stripPageMarkers(rawText).trim()
  if (!text) return false // "no content at all" is handled as its own case

  return alphanumericRatio(text) < MIN_ALPHANUMERIC_RATIO || realWordRatio(text) < MIN_REAL_WORD_RATIO
}

export async function parsePdf(buffer) {
  // Sprint 8-8: this function used to log up to 2000 characters of the
  // actual extracted document text (and, on the OCR path, the OCR'd
  // text) to the server console on every upload — a development aid for
  // visually checking extraction quality that had no place shipping to
  // production, since uploaded materials can contain the student's own
  // notes or other content they'd reasonably expect to stay private.
  // Only non-content status logs (garbled/empty detection, OCR
  // success/failure) remain below.
  const parser = new PDFParse({ data: buffer })

  try {
    let text
    try {
      const result = await parser.getText()
      text = (result.text || '').trim()
    } catch (err) {
      console.error('[pdf-parser] getText() failed:', err)
      throw Object.assign(new Error('Could not read this PDF file.'), { code: 'PDF_READ_FAILED' })
    }

    const hasRealContent = stripPageMarkers(text).trim().length > 0
    const garbled = hasRealContent && looksLikeGarbledText(text)

    if (hasRealContent && !garbled) {
      return normalizeText(text)
    }

    // Either no text layer at all (likely a scanned/image-only PDF) or a
    // text layer that decoded to garbage (likely a broken/missing
    // ToUnicode CMap on an embedded font). Neither is fixable by
    // reprocessing the same extracted string — both need OCR.
    console.log(
      `[pdf-parser] ${garbled ? 'Garbled' : 'Empty'} text layer detected — falling back to OCR.`
    )

    let ocrText
    try {
      ocrText = await ocrPdfPages(parser)
    } catch (err) {
      console.error('[pdf-parser] OCR fallback failed:', err)
      throw Object.assign(
        new Error(
          garbled
            ? "This PDF's text couldn't be read correctly (likely an embedded font encoding issue), and the OCR fallback also failed."
            : "This PDF doesn't contain extractable text (it may be a scanned document), and the OCR fallback also failed."
        ),
        { code: 'OCR_FALLBACK_FAILED' }
      )
    }

    if (!ocrText || !ocrText.trim() || !stripPageMarkers(ocrText).trim()) {
      throw Object.assign(
        new Error(
          "This PDF doesn't contain readable text, even after OCR. It may be a low-quality scan or contain no text content."
        ),
        { code: 'NO_TEXT_LAYER' }
      )
    }

    console.log('[pdf-parser] OCR fallback succeeded.')

    return normalizeText(ocrText)
  } finally {
    await parser.destroy().catch(() => {})
  }
}
