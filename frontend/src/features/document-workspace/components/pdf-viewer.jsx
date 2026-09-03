import * as React from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { ChevronUp, ChevronDown, Loader2, AlertCircle } from 'lucide-react'
import { AnnotationLayer } from './annotation-layer'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

/**
 * Sprint 8-23: Document Workspace — PDF rendering (PRD §6). The only
 * format in this app with a real in-browser renderer: pdf.js draws the
 * ORIGINAL uploaded file directly from its signed download URL onto a
 * <canvas>, one page at a time — page count, page navigation, and zoom
 * all come from pdf.js's own document/page objects, never fabricated
 * from extracted_text (which carries no coordinate/page geometry at all,
 * per the Phase 0 audit).
 *
 * Known limitation, disclosed rather than silently worked around: the
 * signed download URL used here expires 5 minutes after being issued
 * (storage-service.js's getDownloadUrl default). For the file sizes this
 * app's upload limit already allows, the initial byte fetch pdf.js
 * performs comfortably completes well inside that window in virtually
 * every case; there is no session-long token refresh here. See the
 * Sprint 8-23 final report for this constraint in full.
 */
export function PdfViewer({ downloadUrl, annotations, tool, selectedAnnotationId, onSelectAnnotation, onCreateAnnotation, onUpdateAnnotation, onDeleteAnnotation, zoom, onDocumentLoaded, readOnly }) {
  const [pdfDoc, setPdfDoc] = React.useState(null)
  const [numPages, setNumPages] = React.useState(0)
  const [currentPage, setCurrentPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState(null)
  const containerRef = React.useRef(null)
  const pageRefs = React.useRef({})

  React.useEffect(() => {
    if (!downloadUrl) return
    let cancelled = false
    setLoading(true)
    setError(null)

    const loadingTask = pdfjsLib.getDocument(downloadUrl)
    loadingTask.promise
      .then((doc) => {
        if (cancelled) return
        setPdfDoc(doc)
        setNumPages(doc.numPages)
        onDocumentLoaded?.(doc.numPages)
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not load this PDF.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
      loadingTask.destroy?.()
    }
  }, [downloadUrl]) // eslint-disable-line react-hooks/exhaustive-deps -- onDocumentLoaded is a stable callback identity isn't guaranteed by the caller; re-running the whole PDF load on every parent re-render would be wrong. Intentionally re-runs only when the document itself changes.

  function scrollToPage(pageNumber) {
    const el = pageRefs.current[pageNumber]
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // Tracks which page is most visible in the scroll container, so the
  // "Page N of M" indicator and any new annotation created while
  // scrolled reflect the page the student is actually looking at.
  React.useEffect(() => {
    if (!pdfDoc || !containerRef.current) return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)
        if (visible[0]) {
          const page = Number(visible[0].target.dataset.page)
          if (page) setCurrentPage(page)
        }
      },
      { root: containerRef.current, threshold: [0.5] }
    )
    Object.values(pageRefs.current).forEach((el) => el && observer.observe(el))
    return () => observer.disconnect()
  }, [pdfDoc, numPages])

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-ink-soft dark:text-fog">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading PDF…
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-error">
        <AlertCircle className="h-5 w-5" />
        <p>Couldn't load this PDF. {error}</p>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-center gap-2 border-b border-ink/10 px-3 py-1.5 text-xs text-ink-soft dark:border-paper/10 dark:text-fog">
        <button
          type="button"
          aria-label="Previous page"
          onClick={() => scrollToPage(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          className="rounded p-1 hover:bg-ink/5 disabled:opacity-30 dark:hover:bg-paper/10"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
        <span>
          Page {currentPage} of {numPages}
        </span>
        <button
          type="button"
          aria-label="Next page"
          onClick={() => scrollToPage(Math.min(numPages, currentPage + 1))}
          disabled={currentPage >= numPages}
          className="rounded p-1 hover:bg-ink/5 disabled:opacity-30 dark:hover:bg-paper/10"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </div>

      <div ref={containerRef} className="flex-1 overflow-auto bg-ink/5 p-4 dark:bg-charcoal">
        <div className="mx-auto flex max-w-full flex-col items-center gap-4">
          {Array.from({ length: numPages }, (_, i) => i + 1).map((pageNumber) => (
            <PdfPage
              key={pageNumber}
              pdfDoc={pdfDoc}
              pageNumber={pageNumber}
              zoom={zoom}
              registerRef={(el) => {
                pageRefs.current[pageNumber] = el
              }}
              annotations={annotations.filter((a) => a.pageOrSection === pageNumber)}
              tool={tool}
              selectedAnnotationId={selectedAnnotationId}
              onSelectAnnotation={onSelectAnnotation}
              onCreateAnnotation={(partial) => onCreateAnnotation({ ...partial, pageOrSection: pageNumber })}
              onUpdateAnnotation={onUpdateAnnotation}
              onDeleteAnnotation={onDeleteAnnotation}
              readOnly={readOnly}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function PdfPage({ pdfDoc, pageNumber, zoom, registerRef, annotations, tool, selectedAnnotationId, onSelectAnnotation, onCreateAnnotation, onUpdateAnnotation, onDeleteAnnotation, readOnly }) {
  const canvasRef = React.useRef(null)
  const wrapperRef = React.useRef(null)
  const [size, setSize] = React.useState({ width: 0, height: 0 })
  const renderTaskRef = React.useRef(null)

  React.useEffect(() => {
    let cancelled = false
    pdfDoc.getPage(pageNumber).then((page) => {
      if (cancelled) return
      const viewport = page.getViewport({ scale: zoom * 1.5 }) // 1.5 base scale for crisp default rendering
      const canvas = canvasRef.current
      if (!canvas) return
      canvas.width = viewport.width
      canvas.height = viewport.height
      setSize({ width: viewport.width, height: viewport.height })

      renderTaskRef.current?.cancel()
      const task = page.render({ canvasContext: canvas.getContext('2d'), viewport })
      renderTaskRef.current = task
      task.promise.catch((err) => {
        if (err?.name !== 'RenderingCancelledException') console.error('[pdf-viewer] page render failed:', err)
      })
    })
    return () => {
      cancelled = true
      renderTaskRef.current?.cancel()
    }
  }, [pdfDoc, pageNumber, zoom])

  return (
    <div
      ref={(el) => {
        wrapperRef.current = el
        registerRef(el)
      }}
      data-page={pageNumber}
      className="relative shadow-md"
      style={{ width: size.width || undefined, height: size.height || undefined }}
    >
      <canvas ref={canvasRef} className="block" />
      <AnnotationLayer
        annotations={annotations}
        tool={tool}
        selectedId={selectedAnnotationId}
        onSelect={onSelectAnnotation}
        onCreate={onCreateAnnotation}
        onUpdate={onUpdateAnnotation}
        onDelete={onDeleteAnnotation}
        readOnly={readOnly}
      />
    </div>
  )
}
