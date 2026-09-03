import * as React from 'react'
import { Link } from 'react-router-dom'
import { MoreVertical, Pencil, Trash2 } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { getSubjectIcon } from '../subject-options'
import { formatRelativeTime } from '@/lib/utils'

export function SubjectCard({ subject, materialCount, onEdit, onDelete }) {
  const [menuOpen, setMenuOpen] = React.useState(false)
  const menuRef = React.useRef(null)
  const Icon = getSubjectIcon(subject.icon)
  const color = subject.color || '#5B6EF5'

  React.useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <Card className="group relative h-full p-5 transition-all hover:-translate-y-0.5 hover:border-indigo/40 hover:shadow-sm">
      <Link to={`/subjects/${subject.id}`} className="block">
        <div
          className="flex h-10 w-10 items-center justify-center rounded-lg"
          style={{ backgroundColor: `${color}1A`, color }}
        >
          <Icon className="h-5 w-5" strokeWidth={1.75} />
        </div>
        <h3 className="mt-4 pr-6 font-display text-lg">{subject.name}</h3>
        {subject.description && (
          <p className="mt-1 line-clamp-2 text-sm text-ink-soft dark:text-fog">{subject.description}</p>
        )}
        <div className="mt-4 flex items-center justify-between font-mono text-xs text-ink-soft dark:text-fog">
          {/* Sprint 8-6: real material count, computed by the caller from
              the materials list it already fetches (see subjects.jsx /
              subject-grid.jsx). Falls back to "—" rather than "0" when the
              caller hasn't computed one yet, so this never claims a subject
              has zero materials before the count is actually known. */}
          <span>{materialCount === undefined ? '—' : `${materialCount} ${materialCount === 1 ? 'note' : 'notes'}`}</span>
          <span>Updated {formatRelativeTime(subject.updated_at)}</span>
        </div>
      </Link>

      {/* Sprint 8-6: the options menu only renders when a caller actually
          wired up edit/delete (the Subjects page). The Dashboard reuses
          this same card read-only, so it shouldn't show a "⋮" that opens
          a menu whose actions silently do nothing. */}
      {(onEdit || onDelete) && (
      <div className="absolute right-4 top-4" ref={menuRef}>
        <button
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setMenuOpen((o) => !o)
          }}
          aria-label="Subject options"
          className="flex h-7 w-7 items-center justify-center rounded-full text-ink-soft opacity-0 transition-opacity hover:bg-ink/5 group-hover:opacity-100 dark:text-fog dark:hover:bg-paper/10"
        >
          <MoreVertical className="h-4 w-4" />
        </button>

        {menuOpen && (
          <div className="absolute right-0 top-8 z-10 w-36 overflow-hidden rounded-lg border border-ink/10 bg-paper py-1.5 shadow-lg dark:border-paper/10 dark:bg-charcoal-raised">
            <button
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setMenuOpen(false)
                onEdit?.(subject)
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-ink/5 dark:hover:bg-paper/10"
            >
              <Pencil className="h-3.5 w-3.5" /> Rename
            </button>
            <button
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setMenuOpen(false)
                onDelete?.(subject)
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-error transition-colors hover:bg-error-soft dark:text-error dark:hover:bg-error/15"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          </div>
        )}
      </div>
      )}
    </Card>
  )
}
