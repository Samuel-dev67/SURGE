import * as React from 'react'
import { FileWarning, Loader2 } from 'lucide-react'
import { PdfViewer } from './pdf-viewer'
import { TextViewer } from './text-viewer'
import { SelectionActionsMenu, useTextSelection } from './selection-actions-menu'

// Sprint 8-23: Document Workspace — Phase 4. Which formats get the real
// pdf.js renderer vs. the faithful-text fallback, decided purely by
// mime_type (the same field every other part of this app already uses
// to identify a material's format — see FileTypeBadge in
// material-detail.jsx). Anything not in either set is an unsupported
// format, shown honestly rather than attempting a broken render.
const TEXT_VIEWER_MIME_TYPES = new Set([
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', // .pptx
  'audio/mpeg',
  'audio/wav',
  'audio/mp4',
  'audio/x-wav',
])

export function DocumentViewer({
  material,
  downloadUrl,
  loadingDownloadUrl,
  annotations,
  tool,
  selectedAnnotationId,
  onSelectAnnotation,
  onCreateAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onAskAboutSelection,
  zoom,
  readOnly,
}) {
  const textContainerRef = React.useRef(null)
  const { selection, clear: clearSelection } = useTextSelection(textContainerRef)

  if (material.processing_status !== 'completed') {
    return (
      <ProcessingState status={material.processing_status} />
    )
  }

  const isPdf = material.mime_type === 'application/pdf'
  const isTextBased = TEXT_VIEWER_MIME_TYPES.has(material.mime_type)

  if (!isPdf && !isTextBased) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-ink-soft dark:text-fog">
        <FileWarning className="h-5 w-5" />
        <p>
          {material.original_filename} is a format the workspace can't display yet ({material.mime_type || 'unknown type'}).
        </p>
      </div>
    )
  }

  if (isPdf) {
    if (loadingDownloadUrl || !downloadUrl) {
      return (
        <div className="flex h-full items-center justify-center gap-2 text-sm text-ink-soft dark:text-fog">
          <Loader2 className="h-4 w-4 animate-spin" /> Preparing document…
        </div>
      )
    }
    return (
      <PdfViewer
        downloadUrl={downloadUrl}
        annotations={annotations}
        tool={tool}
        selectedAnnotationId={selectedAnnotationId}
        onSelectAnnotation={onSelectAnnotation}
        onCreateAnnotation={onCreateAnnotation}
        onUpdateAnnotation={onUpdateAnnotation}
        onDeleteAnnotation={onDeleteAnnotation}
        zoom={zoom}
        readOnly={readOnly}
      />
    )
  }

  return (
    <div ref={textContainerRef} className="relative h-full">
      <TextViewer
        material={material}
        annotations={annotations}
        tool={tool}
        selectedAnnotationId={selectedAnnotationId}
        onSelectAnnotation={onSelectAnnotation}
        onCreateAnnotation={onCreateAnnotation}
        onUpdateAnnotation={onUpdateAnnotation}
        onDeleteAnnotation={onDeleteAnnotation}
        zoom={zoom}
        readOnly={readOnly}
      />
      {selection && (
        <SelectionActionsMenu
          position={selection.position}
          selectedText={selection.text}
          onAsk={(prompt, text) => {
            onAskAboutSelection(prompt, text)
            clearSelection()
          }}
          onClose={clearSelection}
        />
      )}
    </div>
  )
}

function ProcessingState({ status }) {
  if (status === 'processing' || status === 'pending') {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-ink-soft dark:text-fog">
        <Loader2 className="h-4 w-4 animate-spin" /> This material is still processing — check back shortly.
      </div>
    )
  }
  if (status === 'failed') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-error">
        <FileWarning className="h-5 w-5" />
        <p>This material failed to process, so it can't be opened in the workspace yet. Try reprocessing it from the Materials page.</p>
      </div>
    )
  }
  return (
    <div className="flex h-full items-center justify-center text-sm text-ink-soft dark:text-fog">
      This material isn't ready to view yet.
    </div>
  )
}
