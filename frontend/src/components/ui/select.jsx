import * as React from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Sprint 8-23: Document Workspace's first real need for a select/dropdown
 * primitive — no existing Select/Dropdown component was found anywhere
 * in the design system during Phase 0 inspection (the subject picker and
 * explanation-mode selector are both hand-rolled button groups, not a
 * dropdown). Rather than hand-roll yet another one-off for the material
 * selector, this is a small, real primitive other features can reuse.
 *
 * Deliberately a styled native <select>, not a custom listbox widget:
 * native <select> gets keyboard navigation, screen reader semantics, and
 * mobile-native pickers for free, matching this app's "reuse existing
 * platform behavior, don't reinvent it" bias elsewhere (e.g. Dialog's
 * focus trap is the only place custom a11y logic was actually
 * necessary). `children` are plain <option> elements — callers use this
 * exactly like a native select.
 */
export const Select = React.forwardRef(function Select({ className, children, ...props }, ref) {
  return (
    <div className="relative inline-block">
      <select
        ref={ref}
        className={cn(
          'h-9 appearance-none rounded-lg border border-ink/15 bg-paper pl-3 pr-8 text-sm text-ink transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo focus-visible:ring-offset-2 focus-visible:ring-offset-paper',
          'disabled:pointer-events-none disabled:opacity-50',
          'dark:border-paper/20 dark:bg-charcoal-raised dark:text-paper dark:focus-visible:ring-offset-charcoal',
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft dark:text-fog" />
    </div>
  )
})
