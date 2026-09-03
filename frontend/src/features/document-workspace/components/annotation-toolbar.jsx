import * as React from 'react'
import { Highlighter, Pen, Eraser, Type, Undo2, Redo2, ZoomIn, ZoomOut, Maximize2, MousePointer2, Download, Loader2, Check, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Tooltip } from '@/components/ui/tooltip'
import { Button } from '@/components/ui/button'

const TOOLS = [
  { id: 'select', label: 'Select', icon: MousePointer2 },
  { id: 'highlight', label: 'Highlight', icon: Highlighter },
  { id: 'marker', label: 'Marker / pen', icon: Pen },
  { id: 'textbox', label: 'Text box', icon: Type },
  { id: 'eraser', label: 'Eraser', icon: Eraser },
]

/**
 * Sprint 8-23: Document Workspace annotation toolbar (PRD §7/§19).
 * Deliberately docked at the bottom of the viewer, as the PRD specifies,
 * rather than a floating/side toolbar — keeps it out of the way of the
 * document itself and consistently reachable regardless of scroll
 * position or zoom.
 *
 * Every control is icon + Tooltip (accessible label) rather than
 * icon-only with no text alternative, per PRD §19.
 */
export function AnnotationToolbar({
  tool,
  onToolChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  saveState,
  onExport,
  exporting,
  exportDisabled,
  readOnly,
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-t border-ink/10 bg-paper/95 px-2 py-2 backdrop-blur dark:border-paper/10 dark:bg-charcoal-raised/95">
      {!readOnly && (
        <div className="flex items-center gap-1 rounded-lg border border-ink/10 p-1 dark:border-paper/15">
          {TOOLS.map(({ id, label, icon: Icon }) => (
            <Tooltip key={id} label={label}>
              <button
                type="button"
                aria-label={label}
                aria-pressed={tool === id}
                onClick={() => onToolChange(id)}
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-md transition-colors',
                  tool === id ? 'bg-indigo text-white' : 'text-ink-soft hover:bg-ink/5 dark:text-fog dark:hover:bg-paper/10'
                )}
              >
                <Icon className="h-4 w-4" />
              </button>
            </Tooltip>
          ))}
        </div>
      )}

      {!readOnly && (
        <div className="flex items-center gap-1 rounded-lg border border-ink/10 p-1 dark:border-paper/15">
          <Tooltip label="Undo">
            <button
              type="button"
              aria-label="Undo"
              disabled={!canUndo}
              onClick={onUndo}
              className="flex h-8 w-8 items-center justify-center rounded-md text-ink-soft hover:bg-ink/5 disabled:opacity-30 disabled:hover:bg-transparent dark:text-fog dark:hover:bg-paper/10"
            >
              <Undo2 className="h-4 w-4" />
            </button>
          </Tooltip>
          <Tooltip label="Redo">
            <button
              type="button"
              aria-label="Redo"
              disabled={!canRedo}
              onClick={onRedo}
              className="flex h-8 w-8 items-center justify-center rounded-md text-ink-soft hover:bg-ink/5 disabled:opacity-30 disabled:hover:bg-transparent dark:text-fog dark:hover:bg-paper/10"
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </Tooltip>
        </div>
      )}

      <div className="flex items-center gap-1 rounded-lg border border-ink/10 p-1 dark:border-paper/15">
        <Tooltip label="Zoom out">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={onZoomOut}
            className="flex h-8 w-8 items-center justify-center rounded-md text-ink-soft hover:bg-ink/5 dark:text-fog dark:hover:bg-paper/10"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
        </Tooltip>
        <span className="w-10 text-center text-xs text-ink-soft dark:text-fog">{Math.round(zoom * 100)}%</span>
        <Tooltip label="Zoom in">
          <button
            type="button"
            aria-label="Zoom in"
            onClick={onZoomIn}
            className="flex h-8 w-8 items-center justify-center rounded-md text-ink-soft hover:bg-ink/5 dark:text-fog dark:hover:bg-paper/10"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
        </Tooltip>
        <Tooltip label="Reset zoom / fit to view">
          <button
            type="button"
            aria-label="Reset zoom"
            onClick={onResetZoom}
            className="flex h-8 w-8 items-center justify-center rounded-md text-ink-soft hover:bg-ink/5 dark:text-fog dark:hover:bg-paper/10"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </Tooltip>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <SaveStateIndicator state={saveState} />
        {!readOnly && (
          <Tooltip label={exportDisabled ? 'Add an annotation to export a copy' : 'Save an annotated PDF copy'}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExport}
              disabled={exportDisabled || exporting}
              className="gap-1.5"
            >
              {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              Export
            </Button>
          </Tooltip>
        )}
      </div>
    </div>
  )
}

function SaveStateIndicator({ state }) {
  if (state === 'saving') {
    return (
      <span className="flex items-center gap-1 text-xs text-ink-soft dark:text-fog">
        <Loader2 className="h-3 w-3 animate-spin" /> Saving…
      </span>
    )
  }
  if (state === 'saved') {
    return (
      <span className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
        <Check className="h-3 w-3" /> Saved
      </span>
    )
  }
  if (state === 'error') {
    return (
      <span className="flex items-center gap-1 text-xs text-error">
        <AlertCircle className="h-3 w-3" /> Save failed — will retry on next edit
      </span>
    )
  }
  return null
}
