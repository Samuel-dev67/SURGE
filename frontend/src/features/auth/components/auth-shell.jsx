import { Link } from 'react-router-dom'
import { BookMarked } from 'lucide-react'

export function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm">
        <Link
          to="/"
          className="mx-auto flex w-fit items-center gap-2 font-display text-lg font-medium"
        >
          <BookMarked className="h-5 w-5 text-indigo" strokeWidth={2} />
          StudyGen AI
        </Link>

        <div className="mt-8 rounded-panel border border-ink/10 bg-paper-dim/40 p-8 dark:border-paper/10 dark:bg-charcoal-raised">
          <h1 className="font-display text-2xl">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-ink-soft dark:text-fog">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>

        {footer && <p className="mt-6 text-center text-sm text-ink-soft dark:text-fog">{footer}</p>}
      </div>
    </div>
  )
}
