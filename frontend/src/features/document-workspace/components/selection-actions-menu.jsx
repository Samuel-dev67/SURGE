import * as React from 'react'
import { Sparkles } from 'lucide-react'

/**
 * Sprint 8-23: Document Workspace — "Ask about selected text" (PRD §10,
 * Phase 3). Available in the text-based viewer only (DOCX/PPTX/TXT/
 * transcripts render real, natively-selectable DOM text). The PDF
 * viewer renders pages to <canvas> with no text layer, so browser text
 * selection isn't available there — adding one (pdf.js's TextLayer) is
 * a real, separately-scoped chunk of work, not something to fake here;
 * this is a disclosed limitation, not a silent gap (see the Sprint 8-23
 * final report).
 *
 * Every quick action funnels through the SAME existing chat send path
 * (use-chat.js's sendMessage(text, { selectedText })) — no new
 * generation pathway, no second AI endpoint. This deliberately does NOT
 * offer "make flashcards/quiz from this selection" — the existing
 * Flashcards/Quiz/Smart Study pages only generate from a whole material,
 * not an arbitrary text span, and building a new selection-based
 * generation flow for them is out of scope for this additive feature
 * (see PRD §10.1 and 8-23 final report's Known Limitations).
 */
const QUICK_ACTIONS = [
  { label: 'Explain this', prompt: 'Explain the passage I selected.' },
  { label: 'Simplify', prompt: 'Explain the passage I selected as simply as possible, like I\u2019m a beginner.' },
  { label: 'Give an example', prompt: 'Give a concrete example related to the passage I selected.' },
  { label: 'Summarize', prompt: 'Summarize the passage I selected in a few sentences.' },
]

export function SelectionActionsMenu({ position, selectedText, onAsk, onClose }) {
  const menuRef = React.useRef(null)

  React.useEffect(() => {
    function handleClickAway(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) onClose()
    }
    document.addEventListener('mousedown', handleClickAway)
    return () => document.removeEventListener('mousedown', handleClickAway)
  }, [onClose])

  if (!position) return null

  return (
    <div
      ref={menuRef}
      style={{ position: 'fixed', left: position.x, top: position.y }}
      className="z-30 flex -translate-x-1/2 -translate-y-full flex-col gap-0.5 rounded-lg border border-ink/10 bg-paper p-1 shadow-lg dark:border-paper/15 dark:bg-charcoal-raised"
    >
      <div className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-ink-soft dark:text-fog">
        <Sparkles className="h-3 w-3" /> Ask StudyGen AI
      </div>
      {QUICK_ACTIONS.map((action) => (
        <button
          key={action.label}
          type="button"
          onClick={() => onAsk(action.prompt, selectedText)}
          className="whitespace-nowrap rounded-md px-3 py-1.5 text-left text-sm text-ink hover:bg-ink/5 dark:text-paper dark:hover:bg-paper/10"
        >
          {action.label}
        </button>
      ))}
    </div>
  )
}

/**
 * Hook: watches for a text selection inside `containerRef` and reports
 * its bounding position (for positioning the popover above it) plus the
 * selected string itself, capped at MAX_SELECTED_TEXT_LENGTH's frontend
 * mirror so an accidental "select all" doesn't produce a menu promising
 * something the backend will reject.
 */
const FRONTEND_MAX_SELECTED_TEXT_LENGTH = 4000

export function useTextSelection(containerRef) {
  const [selection, setSelection] = React.useState(null) // { position: {x,y}, text: string } | null

  React.useEffect(() => {
    function handleMouseUp() {
      const sel = window.getSelection()
      const text = sel?.toString()?.trim()
      if (!text || !containerRef.current) {
        setSelection(null)
        return
      }
      // Only react to selections made inside this viewer's own text,
      // not selections elsewhere on the page (e.g. inside the chat panel).
      const anchorNode = sel.anchorNode
      if (!anchorNode || !containerRef.current.contains(anchorNode)) {
        setSelection(null)
        return
      }
      if (text.length > FRONTEND_MAX_SELECTED_TEXT_LENGTH) {
        setSelection(null)
        return
      }
      const range = sel.getRangeAt(0)
      const rect = range.getBoundingClientRect()
      setSelection({ position: { x: rect.left + rect.width / 2, y: rect.top - 8 }, text })
    }

    document.addEventListener('mouseup', handleMouseUp)
    return () => document.removeEventListener('mouseup', handleMouseUp)
  }, [containerRef])

  function clear() {
    setSelection(null)
    window.getSelection()?.removeAllRanges()
  }

  return { selection, clear }
}
