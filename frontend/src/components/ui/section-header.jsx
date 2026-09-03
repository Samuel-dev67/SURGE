import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Title (+ optional description) with an optional "see all" link, reused
 * across Dashboard 2.0 sections (Continue Studying, Recent Materials,
 * Subjects, ...) so section headings stop being hand-rolled per
 * component.
 */
export function SectionHeader({ title, description, actionLabel, actionTo, className }) {
  return (
    <div className={cn('flex items-end justify-between gap-4', className)}>
      <div>
        <h2 className="font-display text-lg">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-ink-soft dark:text-fog">{description}</p>}
      </div>
      {actionLabel && actionTo && (
        <Link
          to={actionTo}
          className="flex shrink-0 items-center gap-0.5 text-sm text-ink-soft transition-colors hover:text-indigo dark:text-fog"
        >
          {actionLabel}
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  )
}
