import { createWorker, PSM } from 'tesseract.js'
import { cleanPageText } from './ocr-noise-filter.js'

// Render resolution for OCR. This is the single highest-leverage knob
// for accuracy: a PDF's page box is defined in 72-dpi units, so
// scale:N renders at roughly N*72 effective DPI. scale:2 (~144 DPI) was
// producing noticeably poor recognition on small/dense academic text
// (subscripts, footnotes, tightly kerned lecture-slide fonts) — e.g.
// "independent" -> "indapendont". scale:3 (~216 DPI) moves substantially
// closer to the ~300 DPI generally considered Tesseract's accuracy
// sweet spot for this kind of text, at a bounded extra cost: pixel count
// (and roughly proportional CPU/memory) scales with scale^2, so this is
// ~2.25x scale:2, not the ~4x that scale:4 (~288 DPI, barely more DPI
// than scale:3 already gets) would cost for comparatively little
// further gain. Still bounded for the existing 20MB material size cap.
// If real-world results still fall short, raising this to 4 is the
// first thing to try — it's an isolated, reversible constant.
const RENDER_SCALE = 3

/**
 * Renders each page of an already-open pdf-parse document to a PNG and
 * runs OCR over it, concatenating the recognized text with the same
 * "-- N of M --" page-boundary marker convention pdf-parse's getText()
 * uses, so downstream code (chunking, the garbled-text heuristic in
 * pdf-parser.js) doesn't need to know whether text came from the PDF's
 * text layer or from OCR.
 *
 * Takes an already-constructed PDFParse `parser` (not a raw buffer) so
 * the caller keeps ownership of its lifecycle (`parser.destroy()`) and
 * the PDF isn't parsed twice.
 *
 * One worker, reused sequentially across pages (per tesseract.js's own
 * guidance — create once, recognize N times, terminate once). Sequential
 * rather than parallel: this project's processing is deliberately
 * synchronous/non-queued for now (see document-processing-service.js),
 * and OCR is CPU-bound, so running pages one at a time keeps memory and
 * CPU use bounded regardless of page count.
 *
 * @param {import('pdf-parse').PDFParse} parser
 * @returns {Promise<string>}
 */
export async function ocrPdfPages(parser) {
  const screenshot = await parser.getScreenshot({ scale: RENDER_SCALE })
  const pages = screenshot?.pages || []

  if (pages.length === 0) return ''

  const worker = await createWorker('eng')

  try {
    // PSM.AUTO ("fully automatic page segmentation") runs Tesseract's
    // own layout analysis to find text regions and skip non-text
    // regions, instead of forcing the whole page — diagrams, charts,
    // photos and all — to be read as one continuous block of text
    // (Tesseract's default without this set). For a mixed-content
    // academic page (paragraphs + headings + bullets + diagrams), that
    // layout analysis is what keeps most diagram/figure noise out of
    // the output in the first place, before the line-level filter below
    // even runs. preserve_interword_spaces helps keep multi-column-ish
    // layouts (e.g. a term beside a bulleted definition) from being
    // mashed together with no space.
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      preserve_interword_spaces: '1',
    })

    const pageTexts = []
    for (const [i, page] of pages.entries()) {
      const { data } = await worker.recognize(page.data, {}, { text: true, blocks: true })

      if (typeof data?.confidence === 'number') {
        console.log(`[ocr] page ${i + 1}/${pages.length} confidence: ${data.confidence.toFixed(1)}%`)
      }

      pageTexts.push(cleanPageText(data))
    }

    return pageTexts.map((pageText, i) => `${pageText}\n\n-- ${i + 1} of ${pages.length} --`).join('\n\n')
  } finally {
    await worker.terminate()
  }
}
