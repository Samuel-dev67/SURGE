import * as React from 'react'
import { Loader2, AlertCircle, FolderOpen } from 'lucide-react'
import * as materialsApi from '@/features/materials/materials-api'
import * as workspaceApi from './document-workspace-api'
import { MaterialSelector } from './components/material-selector'
import { DocumentViewer } from './components/document-viewer'
import { AnnotationToolbar } from './components/annotation-toolbar'
import { useAnnotations } from './hooks/use-annotations'

const MIN_ZOOM = 0.5
const MAX_ZOOM = 2.5
const ZOOM_STEP = 0.1

/**
 * Sprint 8-23: Document Workspace (PRD, all phases). Owns:
 *  - which material is selected (Phase 2)
 *  - loading that material + a fresh signed download URL (Phase 4)
 *  - the annotation tool/zoom UI state and the annotation toolbar (Phase 5)
 *  - the unsaved-changes-on-switch warning (Phase 10)
 *  - the export action (Phase 6)
 *
 * `onMaterialChange` is how this tells the parent Chat page which
 * material is active, so Chat can pass it as chat's materialId (Phase 3)
 * — this component never talks to the chat API directly, keeping the
 * existing chat implementation the single owner of that pathway.
 */
export function DocumentWorkspace({ subjectId, selectedMaterialId, onMaterialChange, onAskAboutSelection }) {
  const [material, setMaterial] = React.useState(null)
  const [materialLoading, setMaterialLoading] = React.useState(false)
  const [materialError, setMaterialError] = React.useState(null)
  const [downloadUrl, setDownloadUrl] = React.useState(null)
  const [downloadUrlLoading, setDownloadUrlLoading] = React.useState(false)

  const [tool, setTool] = React.useState('select')
  const [zoom, setZoom] = React.useState(1)
  const [selectedAnnotationId, setSelectedAnnotationId] = React.useState(null)
  const [exporting, setExporting] = React.useState(false)
  const [exportError, setExportError] = React.useState(null)
  const [pendingSwitchTo, setPendingSwitchTo] = React.useState(null) // material id the student is trying to switch to, while a save is in flight

  const annotationsState = useAnnotations(selectedMaterialId)

  // Load the full material record (extracted_text / mime_type /
  // processing_status) whenever the selection changes.
  React.useEffect(() => {
    if (!selectedMaterialId) {
      setMaterial(null)
      return
    }
    let cancelled = false
    setMaterialLoading(true)
    setMaterialError(null)
    materialsApi
      .getMaterial(selectedMaterialId)
      .then((data) => {
        if (!cancelled) setMaterial(data.material)
      })
      .catch((err) => {
        if (!cancelled) setMaterialError(err.message)
      })
      .finally(() => {
        if (!cancelled) setMaterialLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedMaterialId])

  // A fresh signed download URL only for PDFs (the only format that
  // reads the original file bytes directly — see document-viewer.jsx).
  React.useEffect(() => {
    if (!material || material.mime_type !== 'application/pdf') {
      setDownloadUrl(null)
      return
    }
    let cancelled = false
    setDownloadUrlLoading(true)
    materialsApi
      .getDownloadUrl(material.id)
      .then((data) => {
        if (!cancelled) setDownloadUrl(data.url)
      })
      .catch((err) => {
        if (!cancelled) setMaterialError(err.message)
      })
      .finally(() => {
        if (!cancelled) setDownloadUrlLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [material])

  React.useEffect(() => {
    setSelectedAnnotationId(null)
    setTool('select')
    setZoom(1)
    setExportError(null)
  }, [selectedMaterialId])

  function requestSwitchMaterial(nextId) {
    // PRD §10: warn before discarding changes when a save is still in
    // flight for the material being left.
    if (annotationsState.saveState === 'saving') {
      setPendingSwitchTo(nextId)
      return
    }
    onMaterialChange(nextId)
  }

  function confirmSwitch() {
    const next = pendingSwitchTo
    setPendingSwitchTo(null)
    onMaterialChange(next)
  }

  async function handleExport() {
    if (!selectedMaterialId) return
    setExporting(true)
    setExportError(null)
    try {
      // Any in-flight edits should land before we export, so the export
      // reflects the latest annotations rather than a slightly stale set.
      await annotationsState.flushNow()
      const { material: exported } = await workspaceApi.exportAnnotatedCopy(selectedMaterialId)
      window.alert(`Annotated copy saved as "${exported.original_filename}" in this subject's materials.`)
    } catch (err) {
      setExportError(err.message || 'Export failed.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="flex h-full flex-col border-r border-ink/10 dark:border-paper/10">
      <div className="border-b border-ink/10 px-3 py-2 dark:border-paper/10">
        <MaterialSelector subjectId={subjectId} selectedMaterialId={selectedMaterialId} onSelect={requestSwitchMaterial} />
      </div>

      <div className="relative flex-1 overflow-hidden">
        {!selectedMaterialId && (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-ink-soft dark:text-fog">
            <FolderOpen className="h-6 w-6" />
            <p>Select a material above to open it here alongside chat.</p>
          </div>
        )}

        {selectedMaterialId && materialLoading && (
          <div className="flex h-full items-center justify-center gap-2 text-sm text-ink-soft dark:text-fog">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading material…
          </div>
        )}

        {selectedMaterialId && materialError && (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-error">
            <AlertCircle className="h-5 w-5" />
            <p>Couldn't load this material. {materialError}</p>
          </div>
        )}

        {selectedMaterialId && material && !materialLoading && !materialError && (
          <DocumentViewer
            material={material}
            downloadUrl={downloadUrl}
            loadingDownloadUrl={downloadUrlLoading}
            annotations={annotationsState.annotations}
            tool={tool}
            selectedAnnotationId={selectedAnnotationId}
            onSelectAnnotation={setSelectedAnnotationId}
            onCreateAnnotation={annotationsState.addAnnotation}
            onUpdateAnnotation={annotationsState.updateAnnotation}
            onDeleteAnnotation={(id) => {
              annotationsState.removeAnnotation(id)
              if (selectedAnnotationId === id) setSelectedAnnotationId(null)
            }}
            onAskAboutSelection={onAskAboutSelection}
            zoom={zoom}
            readOnly={material.processing_status !== 'completed'}
          />
        )}

        {pendingSwitchTo !== null && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-ink/40 p-4">
            <div className="w-full max-w-sm rounded-xl bg-paper p-4 shadow-xl dark:bg-charcoal-raised">
              <p className="text-sm font-medium text-ink dark:text-paper">Still saving your annotations</p>
              <p className="mt-1 text-sm text-ink-soft dark:text-fog">
                This material's annotations are still being saved. Switching now could lose the most recent change. Switch anyway?
              </p>
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingSwitchTo(null)}
                  className="rounded-lg px-3 py-1.5 text-sm text-ink-soft hover:bg-ink/5 dark:text-fog dark:hover:bg-paper/10"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmSwitch}
                  className="rounded-lg bg-error px-3 py-1.5 text-sm text-white hover:opacity-90"
                >
                  Switch anyway
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {exportError && <p className="border-t border-ink/10 px-3 py-1.5 text-xs text-error dark:border-paper/10">{exportError}</p>}

      {selectedMaterialId && material && (
        <AnnotationToolbar
          tool={tool}
          onToolChange={setTool}
          canUndo={annotationsState.canUndo}
          canRedo={annotationsState.canRedo}
          onUndo={annotationsState.undo}
          onRedo={annotationsState.redo}
          zoom={zoom}
          onZoomIn={() => setZoom((z) => Math.min(MAX_ZOOM, +(z + ZOOM_STEP).toFixed(2)))}
          onZoomOut={() => setZoom((z) => Math.max(MIN_ZOOM, +(z - ZOOM_STEP).toFixed(2)))}
          onResetZoom={() => setZoom(1)}
          saveState={annotationsState.saveState}
          onExport={handleExport}
          exporting={exporting}
          exportDisabled={annotationsState.annotations.length === 0 || material.mime_type !== 'application/pdf'}
          readOnly={material.processing_status !== 'completed'}
        />
      )}
    </div>
  )
}
