import * as React from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { decimateStroke } from '../annotation-utils'

/**
 * Sprint 8-23: Document Workspace annotation surface (PRD §7). Renders
 * over exactly one page/section — the parent (pdf-viewer/text-viewer)
 * mounts one AnnotationLayer per visible page, each scoped to its own
 * `pageOrSection` number, so annotations never cross a page boundary and
 * only the currently-rendered page(s) pay any rendering cost.
 *
 * Positions are stored and rendered as FRACTIONS (0-1) of this layer's
 * own box — see annotation-utils.js — so annotations stay correctly
 * placed across zoom changes without any coordinate rescaling logic
 * here: a CSS percentage naturally tracks the container's current
 * pixel size at any zoom level.
 *
 * `tool` drives interaction mode:
 *   'select'    — click an annotation to select it (for move/delete);
 *                 drag a selected highlight/textbox to reposition it.
 *   'highlight' — drag out a rectangle -> new highlight annotation.
 *   'marker'    — freehand pointer path -> new marker (pen) annotation.
 *   'textbox'   — click once -> a new empty textbox annotation, opened
 *                 for editing immediately.
 *   'eraser'    — click an existing annotation to delete it.
 */
export function AnnotationLayer({
  annotations,
  tool,
  selectedId,
  onSelect,
  onCreate,
  onUpdate,
  onDelete,
  readOnly,
}) {
  const containerRef = React.useRef(null)
  const [draft, setDraft] = React.useState(null) // { type: 'rect'|'path', ...points/rect in pixels }
  const [dragMove, setDragMove] = React.useState(null) // { id, startX, startY, originX, originY } for moving a selected annotation

  function toFraction(clientX, clientY) {
    const rect = containerRef.current.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    }
  }

  function handlePointerDown(e) {
    if (readOnly) return
    // Only left-click / primary touch starts a draw/move gesture.
    if (e.button !== undefined && e.button !== 0) return

    if (tool === 'highlight' || tool === 'textbox') {
      const start = toFraction(e.clientX, e.clientY)
      if (tool === 'textbox') {
        // A textbox is placed with a single click, given a sensible
        // default size — resized afterward via its own handle, not
        // dragged out like a highlight.
        onCreate({
          type: 'textbox',
          position: { x: start.x, y: start.y, width: 0.22, height: 0.1 },
          content: '',
          style: { color: '#5B6EF5' },
        })
        return
      }
      setDraft({ type: 'rect', start, current: start })
      e.currentTarget.setPointerCapture?.(e.pointerId)
      return
    }

    if (tool === 'marker') {
      const start = toFraction(e.clientX, e.clientY)
      setDraft({ type: 'path', points: [start] })
      e.currentTarget.setPointerCapture?.(e.pointerId)
      return
    }
  }

  function handlePointerMove(e) {
    if (!draft) return
    const point = toFraction(e.clientX, e.clientY)
    if (draft.type === 'rect') {
      setDraft((d) => ({ ...d, current: point }))
    } else if (draft.type === 'path') {
      setDraft((d) => ({ ...d, points: [...d.points, point] }))
    }
  }

  function handlePointerUp() {
    if (!draft) return
    if (draft.type === 'rect') {
      const x = Math.min(draft.start.x, draft.current.x)
      const y = Math.min(draft.start.y, draft.current.y)
      const width = Math.abs(draft.current.x - draft.start.x)
      const height = Math.abs(draft.current.y - draft.start.y)
      // A drag shorter than a few pixels' worth is almost certainly an
      // accidental click, not an intended highlight — skip creating a
      // near-invisible annotation.
      if (width > 0.005 && height > 0.005) {
        onCreate({ type: 'highlight', position: { x, y, width, height }, style: { color: '#FDE68A', opacity: 0.4 } })
      }
    } else if (draft.type === 'path' && draft.points.length > 1) {
      onCreate({
        type: 'marker',
        position: { points: decimateStroke(draft.points) },
        style: { color: '#F97316', strokeWidth: 4, opacity: 0.5 },
      })
    }
    setDraft(null)
  }

  function handleAnnotationPointerDown(e, annotation) {
    e.stopPropagation()
    if (readOnly) return
    if (tool === 'eraser') {
      onDelete(annotation.id)
      return
    }
    if (tool !== 'select') return
    onSelect(annotation.id)
    if (annotation.type === 'highlight' || annotation.type === 'textbox') {
      setDragMove({
        id: annotation.id,
        startX: e.clientX,
        startY: e.clientY,
        originX: annotation.position.x,
        originY: annotation.position.y,
      })
      e.currentTarget.setPointerCapture?.(e.pointerId)
    }
  }

  function handleAnnotationPointerMove(e) {
    if (!dragMove) return
    const rect = containerRef.current.getBoundingClientRect()
    const dx = (e.clientX - dragMove.startX) / rect.width
    const dy = (e.clientY - dragMove.startY) / rect.height
    const annotation = annotations.find((a) => a.id === dragMove.id)
    if (!annotation) return
    onUpdate(annotation.id, {
      position: {
        ...annotation.position,
        x: Math.max(0, Math.min(1 - (annotation.position.width || 0), dragMove.originX + dx)),
        y: Math.max(0, Math.min(1 - (annotation.position.height || 0), dragMove.originY + dy)),
      },
    })
  }

  function handleAnnotationPointerUp() {
    setDragMove(null)
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        'absolute inset-0',
        // In 'select' mode, empty space must NOT capture pointer events —
        // otherwise this overlay (stacked above the document) would
        // silently block native text selection in the text viewer, even
        // though nothing here needs to see that gesture. Individual
        // annotation elements below opt back in with pointer-events-auto
        // so they remain clickable/movable.
        (readOnly || tool === 'select') ? 'pointer-events-none' : 'pointer-events-auto',
        !readOnly && (tool === 'highlight' || tool === 'marker' || tool === 'textbox') && 'cursor-crosshair',
        !readOnly && tool === 'eraser' && 'cursor-not-allowed'
      )}
      onPointerDown={handlePointerDown}
      onPointerMove={dragMove ? handleAnnotationPointerMove : handlePointerMove}
      onPointerUp={dragMove ? handleAnnotationPointerUp : handlePointerUp}
      onPointerLeave={dragMove ? handleAnnotationPointerUp : handlePointerUp}
    >
      {/* Freehand strokes (marker/drawing) render as one SVG so multiple
          strokes share a single stacking context, drawn beneath
          highlight/textbox boxes which sit at native DOM z-order after it. */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full">
        {annotations
          .filter((a) => a.type === 'marker' || a.type === 'drawing')
          .map((a) => (
            <polyline
              key={a.id}
              points={(a.position.points || []).map((p) => `${p.x * 100}%,${p.y * 100}%`).join(' ')}
              fill="none"
              stroke={a.style?.color || '#F97316'}
              strokeOpacity={a.style?.opacity ?? 0.5}
              strokeWidth={a.style?.strokeWidth || 4}
              strokeLinecap="round"
              strokeLinejoin="round"
              className={cn('pointer-events-auto', !readOnly && tool === 'eraser' && 'cursor-not-allowed')}
              onPointerDown={(e) => handleAnnotationPointerDown(e, a)}
              style={{ vectorEffect: 'non-scaling-stroke' }}
            />
          ))}
        {draft?.type === 'path' && (
          <polyline
            points={draft.points.map((p) => `${p.x * 100}%,${p.y * 100}%`).join(' ')}
            fill="none"
            stroke="#F97316"
            strokeOpacity={0.5}
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>

      {annotations
        .filter((a) => a.type === 'highlight')
        .map((a) => (
          <div
            key={a.id}
            onPointerDown={(e) => handleAnnotationPointerDown(e, a)}
            className={cn(
              'absolute rounded-[2px] pointer-events-auto',
              !readOnly && tool === 'select' && 'cursor-move',
              !readOnly && tool === 'eraser' && 'cursor-not-allowed',
              selectedId === a.id && 'ring-2 ring-indigo'
            )}
            style={{
              left: `${a.position.x * 100}%`,
              top: `${a.position.y * 100}%`,
              width: `${a.position.width * 100}%`,
              height: `${a.position.height * 100}%`,
              backgroundColor: a.style?.color || '#FDE68A',
              opacity: a.style?.opacity ?? 0.4,
            }}
          />
        ))}

      {annotations
        .filter((a) => a.type === 'textbox')
        .map((a) => (
          <TextboxAnnotation
            key={a.id}
            annotation={a}
            selected={selectedId === a.id}
            readOnly={readOnly}
            tool={tool}
            onPointerDownCapture={(e) => handleAnnotationPointerDown(e, a)}
            onChangeContent={(content) => onUpdate(a.id, { content })}
            onResize={(width, height) => onUpdate(a.id, { position: { ...a.position, width, height } })}
            onDelete={() => onDelete(a.id)}
          />
        ))}

      {draft?.type === 'rect' && (
        <div
          className="pointer-events-none absolute rounded-[2px] bg-highlighter/40"
          style={{
            left: `${Math.min(draft.start.x, draft.current.x) * 100}%`,
            top: `${Math.min(draft.start.y, draft.current.y) * 100}%`,
            width: `${Math.abs(draft.current.x - draft.start.x) * 100}%`,
            height: `${Math.abs(draft.current.y - draft.start.y) * 100}%`,
          }}
        />
      )}
    </div>
  )
}

/**
 * A textbox annotation: an editable note pinned at a fractional position.
 * Content is always rendered/edited as plain text (a controlled
 * <textarea>/text node) — never dangerouslySetInnerHTML — so annotation
 * content can never become executable markup (PRD §20).
 */
function TextboxAnnotation({ annotation, selected, readOnly, tool, onPointerDownCapture, onChangeContent, onResize, onDelete }) {
  const [editing, setEditing] = React.useState(false)

  return (
    <div
      onPointerDownCapture={onPointerDownCapture}
      onDoubleClick={() => !readOnly && tool === 'select' && setEditing(true)}
      className={cn(
        'absolute flex flex-col rounded-lg border bg-paper/95 shadow-sm dark:bg-charcoal-raised/95 pointer-events-auto',
        selected ? 'border-indigo' : 'border-ink/15 dark:border-paper/20',
        !readOnly && tool === 'select' && 'cursor-move',
        !readOnly && tool === 'eraser' && 'cursor-not-allowed'
      )}
      style={{
        left: `${annotation.position.x * 100}%`,
        top: `${annotation.position.y * 100}%`,
        width: `${Math.max(annotation.position.width, 0.08) * 100}%`,
        height: `${Math.max(annotation.position.height, 0.06) * 100}%`,
        minWidth: 90,
        minHeight: 40,
      }}
    >
      {selected && !readOnly && (
        <button
          type="button"
          aria-label="Delete text box"
          onClick={onDelete}
          className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-error text-white shadow"
        >
          <X className="h-3 w-3" />
        </button>
      )}
      {editing ? (
        <textarea
          autoFocus
          value={annotation.content || ''}
          onChange={(e) => onChangeContent(e.target.value)}
          onBlur={() => setEditing(false)}
          maxLength={2000}
          className="h-full w-full flex-1 resize-none rounded-lg bg-transparent p-2 text-xs text-ink outline-none dark:text-paper"
          aria-label="Annotation text"
        />
      ) : (
        <p className="flex-1 overflow-auto whitespace-pre-wrap p-2 text-xs text-ink dark:text-paper">
          {annotation.content || <span className="text-ink-soft dark:text-fog">Empty note — double-click to edit</span>}
        </p>
      )}
      {selected && !readOnly && (
        <div
          role="separator"
          aria-label="Resize text box"
          onPointerDown={(e) => {
            e.stopPropagation()
            const startX = e.clientX
            const startY = e.clientY
            const startW = annotation.position.width
            const startH = annotation.position.height
            const parent = e.currentTarget.closest('[class*="absolute inset-0"]')
            function onMove(ev) {
              const rect = parent?.getBoundingClientRect()
              if (!rect) return
              const dw = (ev.clientX - startX) / rect.width
              const dh = (ev.clientY - startY) / rect.height
              onResize(Math.max(0.05, startW + dw), Math.max(0.04, startH + dh))
            }
            function onUp() {
              window.removeEventListener('pointermove', onMove)
              window.removeEventListener('pointerup', onUp)
            }
            window.addEventListener('pointermove', onMove)
            window.addEventListener('pointerup', onUp)
          }}
          className="absolute bottom-0 right-0 h-3 w-3 cursor-se-resize rounded-tl bg-ink/20 dark:bg-paper/20"
        />
      )}
    </div>
  )
}
