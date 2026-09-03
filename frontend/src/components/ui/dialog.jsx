import * as React from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

// Sprint 8-22 (Accessibility): a stable per-instance id pair so the
// dialog's title/description can be wired to aria-labelledby/
// aria-describedby — previously role="dialog" had no accessible name at
// all for screen readers. useId (not a module-level counter) keeps this
// safe under React 18/19 concurrent rendering.
function useDialogIds() {
  const base = React.useId()
  return { titleId: `${base}-title`, descriptionId: `${base}-description` }
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function Dialog({ open, onClose, title, description, children, className }) {
  const { titleId, descriptionId } = useDialogIds()
  const panelRef = React.useRef(null)
  const previouslyFocusedRef = React.useRef(null)

  // Focus management: move focus into the dialog when it opens (so a
  // keyboard/screen-reader user isn't left on a now-hidden trigger
  // behind the overlay), and restore focus to whatever was focused
  // before opening it once it closes — standard modal dialog behavior
  // (WAI-ARIA Dialog (Modal) Pattern) this component didn't previously
  // implement at all.
  React.useEffect(() => {
    if (!open) return
    previouslyFocusedRef.current = document.activeElement
    const panel = panelRef.current
    const firstFocusable = panel?.querySelector(FOCUSABLE_SELECTOR)
    ;(firstFocusable || panel)?.focus()

    return () => {
      const toRestore = previouslyFocusedRef.current
      if (toRestore && typeof toRestore.focus === 'function') toRestore.focus()
    }
  }, [open])

  React.useEffect(() => {
    if (!open) return
    function handleKey(e) {
      if (e.key === 'Escape') {
        onClose?.()
        return
      }
      // Basic focus trap: keep Tab/Shift+Tab cycling within the dialog
      // rather than escaping to the (visually hidden-behind-overlay,
      // but still in the DOM) rest of the page.
      if (e.key !== 'Tab') return
      const panel = panelRef.current
      if (!panel) return
      const focusable = Array.from(panel.querySelectorAll(FOCUSABLE_SELECTOR))
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div
        className="absolute inset-0 bg-ink/30 backdrop-blur-sm dark:bg-charcoal/60"
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          'relative w-full max-w-md rounded-panel border border-ink/10 bg-paper p-6 shadow-xl dark:border-paper/10 dark:bg-charcoal-raised',
          className
        )}
      >
        <div className="flex items-start justify-between">
          <div>
            {title && (
              <h2 id={titleId} className="font-display text-xl">
                {title}
              </h2>
            )}
            {description && (
              <p id={descriptionId} className="mt-1 text-sm text-ink-soft dark:text-fog">
                {description}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-ink-soft transition-colors hover:text-ink dark:text-fog dark:hover:text-paper"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  )
}
