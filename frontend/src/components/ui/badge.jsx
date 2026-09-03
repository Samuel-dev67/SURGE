import { cn } from '@/lib/utils'

/**
 * Small pill for status/category labels. Uses the semantic color tokens
 * from index.css (Sprint 8-6 design system pass) instead of one-off
 * Tailwind color utilities, so a "success" badge always means the same
 * green everywhere it appears (dashboard, material cards, quiz results).
 */
const VARIANT_CLASSES = {
  neutral: 'bg-ink/8 text-ink-soft dark:bg-paper/10 dark:text-fog',
  indigo: 'bg-indigo/10 text-indigo',
  success: 'bg-success-soft text-success dark:bg-success/15 dark:text-success',
  warning: 'bg-warning-soft text-warning dark:bg-warning/15 dark:text-warning',
  error: 'bg-error-soft text-error dark:bg-error/15 dark:text-error',
  info: 'bg-info-soft text-info dark:bg-info/15 dark:text-info',
  // Sprint 8-6.5 semantic identity variants — see index.css for the
  // focus/calm/attention/energy/danger/creative palette this draws from.
  attention: 'bg-attention-soft text-attention dark:bg-attention/15 dark:text-attention',
  energy: 'bg-energy-soft text-energy dark:bg-energy/15 dark:text-energy',
  creative: 'bg-creative-soft text-creative dark:bg-creative/15 dark:text-creative',
}

export function Badge({ variant = 'neutral', className, children, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs font-medium',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.neutral,
        className
      )}
      {...props}
    >
      {children}
    </span>
  )
}
