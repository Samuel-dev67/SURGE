import { PDFDocument, rgb } from 'pdf-lib'
import * as storageService from '../storage/storage-service.js'
import { getMaterial } from '../materials/materials-service.js'
import { supabaseAdmin } from '../../db/supabase-client.js'
import { listAnnotations } from './annotations-service.js'
import { processDocument } from '../documents/document-processing-service.js'

/**
 * Sprint 8-23: Document Workspace — annotated-copy export (Phase 6/PRD
 * §9). PDF ONLY. This is a deliberate, disclosed limitation, not an
 * oversight:
 *
 * - DOCX/PPTX have no in-repo library capable of writing back a valid
 *   .docx/.pptx with visual annotation marks burned in (mammoth is
 *   read-only; the PPTX parser only reads <a:t> text runs, never the
 *   full OOXML shape tree needed to safely re-serialize a presentation).
 *   Attempting either without a real writer would risk producing a
 *   corrupt or misleading "export" — exactly what PRD §9 forbids
 *   ("never claim a binary file was modified when it was not").
 * - TXT/transcript/audio/YouTube materials have no visual page to burn
 *   marks onto in the first place; their annotations remain queryable
 *   via GET /api/materials/:id/annotations (the state itself is never
 *   lost), just not exportable as a modified binary.
 *
 * For a PDF, pdf-lib (already vetted, MIT-licensed, no native
 * dependencies — safe for the ₹0/no-heavyweight-framework constraint)
 * loads the ORIGINAL file's bytes, draws each saved annotation onto its
 * page as real PDF content, and saves a brand-new PDF byte stream. The
 * original object in Storage is never opened for writing, only read —
 * see storageService.downloadFile below, which is a plain download, not
 * an upload back to the same path.
 *
 * The result is stored as an ordinary new study_materials row (source_type
 * = 'annotated_copy', migration 0019), reusing the exact same upload/
 * storage/processing/RAG pipeline every other material already goes
 * through — including being independently askable in chat, since it's
 * processed like any other PDF. No parallel "export" storage or table.
 */

function clampUnit(n) {
  return Math.max(0, Math.min(1, typeof n === 'number' && Number.isFinite(n) ? n : 0))
}

function hexToRgb01(hex) {
  const match = typeof hex === 'string' && /^#([0-9a-fA-F]{6})$/.exec(hex)
  if (!match) return { r: 1, g: 0.92, b: 0.23 } // default highlighter yellow
  const int = parseInt(match[1], 16)
  return {
    r: ((int >> 16) & 255) / 255,
    g: ((int >> 8) & 255) / 255,
    b: (int & 255) / 255,
  }
}

/**
 * Draws one annotation onto a pdf-lib page. Coordinates in `position`
 * are stored by the frontend as fractions of the page's rendered
 * width/height (0-1), NOT pixels — this is what makes them portable
 * regardless of the zoom level they were created at (see
 * annotation-utils.js on the frontend). Anything outside a sane 0-1
 * range is clamped rather than trusted verbatim, since position is
 * client-supplied data.
 */
function drawAnnotation(page, annotation) {
  const { width, height } = page.getSize()
  const pos = annotation.position || {}
  const color = hexToRgb01(annotation.style?.color)
  const opacity = annotation.style?.opacity !== undefined ? clampUnit(annotation.style.opacity) : undefined

  if (annotation.type === 'highlight' || annotation.type === 'textbox') {
    const x = clampUnit(pos.x) * width
    const yTop = clampUnit(pos.y) * height
    const w = clampUnit(pos.width) * width
    const h = clampUnit(pos.height) * height
    // PDF coordinates are bottom-left origin; stored position is
    // top-left origin (matches how the browser viewer/DOM measures it).
    const y = height - yTop - h

    if (annotation.type === 'highlight') {
      page.drawRectangle({
        x,
        y,
        width: w,
        height: h,
        color: rgb(color.r, color.g, color.b),
        opacity: opacity ?? 0.35,
      })
      return
    }

    // textbox: a light background box plus the note's text content —
    // never rendered as raw HTML/markup, plain PDF text drawing only.
    page.drawRectangle({
      x,
      y,
      width: w,
      height: h,
      color: rgb(1, 1, 1),
      opacity: 0.85,
      borderColor: rgb(color.r, color.g, color.b),
      borderWidth: 1,
    })
    const text = typeof annotation.content === 'string' ? annotation.content.slice(0, 500) : ''
    if (text) {
      page.drawText(text, {
        x: x + 4,
        y: y + Math.max(h - 14, 2),
        size: 10,
        maxWidth: Math.max(w - 8, 10),
        color: rgb(0.1, 0.1, 0.1),
      })
    }
    return
  }

  if (annotation.type === 'marker' || annotation.type === 'drawing') {
    // A freehand stroke: an ordered list of {x, y} points, each a
    // fraction of page width/height, same convention as above.
    const points = Array.isArray(pos.points) ? pos.points : []
    if (points.length < 2) return

    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]
      const b = points[i + 1]
      if (!a || !b) continue
      page.drawLine({
        start: { x: clampUnit(a.x) * width, y: height - clampUnit(a.y) * height },
        end: { x: clampUnit(b.x) * width, y: height - clampUnit(b.y) * height },
        thickness: typeof annotation.style?.strokeWidth === 'number' ? Math.max(1, Math.min(20, annotation.style.strokeWidth)) : 3,
        color: rgb(color.r, color.g, color.b),
        opacity: opacity ?? (annotation.type === 'marker' ? 0.45 : 1),
      })
    }
  }
}

export async function exportAnnotatedCopy(userId, materialId) {
  const material = await getMaterial(userId, materialId)

  if (material.mime_type !== 'application/pdf') {
    throw Object.assign(
      new Error('Annotated-copy export is currently only supported for PDF materials.'),
      { status: 422 }
    )
  }

  const annotations = await listAnnotations(userId, materialId)
  if (annotations.length === 0) {
    throw Object.assign(new Error('No annotations to export for this material.'), { status: 422 })
  }

  const originalBytes = await storageService.downloadFile(material.storage_path)

  let pdfDoc
  try {
    pdfDoc = await PDFDocument.load(originalBytes)
  } catch (err) {
    throw Object.assign(new Error('Could not read the original PDF to export an annotated copy.'), { status: 500 })
  }

  const pages = pdfDoc.getPages()
  for (const annotation of annotations) {
    const pageIndex = (annotation.pageOrSection || 1) - 1
    const page = pages[pageIndex]
    if (!page) continue // annotation references a page beyond this document — skip, don't fail the whole export
    try {
      drawAnnotation(page, annotation)
    } catch (err) {
      // One malformed annotation must never abort the whole export —
      // skip it and continue with the rest.
      console.error('[export-service] Failed to draw one annotation, skipping:', err.message)
    }
  }

  const exportedBytes = await pdfDoc.save()
  const buffer = Buffer.from(exportedBytes)

  const baseName = material.original_filename.replace(/\.pdf$/i, '')
  const exportFilename = `${baseName} — Annotated.pdf`

  const storagePath = storageService.buildStoragePath(userId, material.subject_id, exportFilename)
  await storageService.uploadFile(storagePath, buffer, 'application/pdf')

  const { data: inserted, error } = await supabaseAdmin
    .from('study_materials')
    .insert({
      subject_id: material.subject_id,
      user_id: userId,
      original_filename: exportFilename,
      storage_path: storagePath,
      mime_type: 'application/pdf',
      file_size: buffer.length,
      source_type: 'annotated_copy',
      derived_from_material_id: material.id,
    })
    .select()
    .single()

  if (error) {
    await storageService.deleteFile(storagePath).catch(() => {})
    throw Object.assign(new Error(error.message), { status: 500 })
  }

  // Reuses the exact same processing pipeline every uploaded material
  // goes through — the annotated copy gets its own extracted_text/
  // chunks/embeddings, so it's independently askable in Chat, exactly
  // like any other material. Not awaited-and-blocking on failure: a
  // processing failure here shouldn't make the export API call itself
  // fail, since the file was successfully created and downloadable
  // regardless (matches uploadMaterial's existing controller behavior,
  // where processing is triggered as a follow-up step, not inline with
  // the create response).
  processDocument(inserted).catch((err) => {
    console.error('[export-service] Background processing of annotated copy failed:', err.message)
  })

  return inserted
}

// Exported for tests only.
export const __private__ = { drawAnnotation, hexToRgb01, clampUnit }
