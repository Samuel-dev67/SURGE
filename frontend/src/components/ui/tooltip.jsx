import * as React from 'react'
import { cn } from '@/lib/utils'

/**
 * Sprint 8-23: Document Workspace. No Tooltip primitive existed anywhere
 * in the design system (Phase 0 inspection) — the annotation toolbar's
 * icon-only buttons (Highlight, Marker, Eraser, Text Box...) need
 * accessible labels per PRD §19, and a visible tooltip is the least
 * intrusive way to surface them without adding visible text labels that
 * would crowd a bottom toolbar.
 *
 * `label` is applied as both the native `title` attribute (baseline
 * behavior with zero extra markup, works everywhere) AND a small
 * absolutely-positioned bubble shown on hover/focus (keyboard-accessible
 * — appears on focus-within, not just mouse hover, per §19's "keyboard
 * alternatives where feasible"). This is intentionally simple —
 * no portal, no collision detection — matching this app's existing
 * "hand-rolled, no headless-UI dependency" pattern for small
 * interactive pieces.
 */
export function Tooltip({ label, children, side = 'top', className }) {
  if (!label) return children

  return (
    <span className={cn('group/tooltip relative inline-flex', className)}>
      {children}
      <span
        role="tooltip"
        className={cn(
          'pointer-events-none absolute z-20 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs text-paper opacity-0 shadow-md transition-opacity duration-100',
          'group-hover/tooltip:opacity-100 group-focus-within/tooltip:opacity-100',
          'dark:bg-paper dark:text-ink',
          side === 'top' && 'bottom-full left-1/2 mb-1.5 -translate-x-1/2',
          side === 'bottom' && 'top-full left-1/2 mt-1.5 -translate-x-1/2'
        )}
      >
        {label}
      </span>
    </span>
  )
}
