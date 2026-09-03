import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'

export function EmptyState({ icon: Icon, title, description, actionLabel, actionTo, onAction }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo/10 text-indigo">
        <Icon className="h-5 w-5" strokeWidth={1.75} />
      </div>
      <p className="mt-4 text-sm font-medium">{title}</p>
      <p className="mt-1 max-w-xs text-sm text-ink-soft dark:text-fog">{description}</p>
      {actionLabel && actionTo && (
        <Button as={Link} to={actionTo} variant="outline" size="sm" className="mt-5">
          {actionLabel}
        </Button>
      )}
      {actionLabel && onAction && !actionTo && (
        <Button onClick={onAction} variant="outline" size="sm" className="mt-5">
          {actionLabel}
        </Button>
      )}
    </div>
  )
}
