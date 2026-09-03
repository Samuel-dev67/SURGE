import * as React from 'react'
import { FileWarning } from 'lucide-react'
import { AnnotationLayer } from './annotation-layer'

/**
 * Sprint 8-23: Document Workspace — faithful text viewer for formats
 * with no real in-browser binary renderer (DOCX, PPTX, TXT, audio/
 * YouTube transcripts). Per Phase 0's finding, this app has no
 * client-side DOCX/PPTX rendering library, and building one is out of
 * scope for an additive feature under a "no heavyweight new framework"
 * constraint — so this shows the SAME extracted_text the rest of the
 * app already displays (material-detail.jsx's preview), just with real
 * zoom (font-size based) and scrolling, and it is what the annotation
 * layer draws over.
 *
 * This is a plain read-only text view: extracted_text is always
 * rendered as a text node (via React children, never
 * dangerouslySetInnerHTML), so nothing in a document's extracted
 * content can become executable markup, regardless of what the source
 * file contained (PRD §20).
 *
 * pageOrSection is always 1 here — there is no real pagination for
 * these formats (see migration 0019's column comment) — the whole
 * scrollable text view is one annotation "page."
 */
export function TextViewer({ material, annotations, tool, selectedAnnotationId, onSelectAnnotation, onCreateAnnotation, onUpdateAnnotation, onDeleteAnnotation, zoom, readOnly }) {
  const text = material.extracted_text

  if (!text || !text.trim()) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-ink-soft dark:text-fog">
        <FileWarning className="h-5 w-5" />
        <p>No extracted text is available for this material yet.</p>
      </div>
    )
  }

  return (
    <div className="h-full overflow-auto bg-paper p-6 dark:bg-charcoal">
      <div className="relative mx-auto max-w-3xl rounded-lg border border-ink/10 bg-paper p-8 shadow-sm dark:border-paper/10 dark:bg-charcoal-raised">
        <p
          className="whitespace-pre-wrap font-serif text-ink dark:text-paper"
          style={{ fontSize: `${0.95 * zoom}rem`, lineHeight: 1.7 }}
        >
          {text}
        </p>
        <AnnotationLayer
          annotations={annotations.filter((a) => a.pageOrSection === 1)}
          tool={tool}
          selectedId={selectedAnnotationId}
          onSelect={onSelectAnnotation}
          onCreate={(partial) => onCreateAnnotation({ ...partial, pageOrSection: 1 })}
          onUpdate={onUpdateAnnotation}
          onDelete={onDeleteAnnotation}
          readOnly={readOnly}
        />
      </div>
    </div>
  )
}
