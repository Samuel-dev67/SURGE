import * as React from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Circle, CalendarCheck } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import * as studyPlansApi from '@/features/study-plans/study-plans-api'
import { TASK_TYPES, ACCENT_CLASSES } from '@/features/study-plans/plan-options'

/**
 * Sprint 8-14 — "Today's Study Tasks" (sprint goal #6). Real tasks from
 * every active study plan's real generated schedule
 * (GET /api/study-plans/today) — if the student has no plan, or nothing
 * is scheduled today, that's the honest empty state, not a sample
 * checklist.
 */
export function TodayTasksCard({ items, loading, onToggle }) {
  const [busyId, setBusyId] = React.useState(null)

  async function handleToggle(task) {
    setBusyId(task.id)
    try {
      await onToggle(task)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Card className="p-6">
      <h2 className="font-display text-lg">Today's study tasks</h2>

      {loading ? (
        <div className="mt-4 space-y-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-9 animate-pulse rounded-lg bg-ink/5 dark:bg-paper/5" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="Nothing scheduled today"
          description="Create a study plan to get a real daily schedule built from your materials and progress."
          actionLabel="Create a study plan"
          actionTo="/study-plans/new"
        />
      ) : (
        <ul className="mt-3 space-y-1.5">
          {items.map((task) => {
            const config = TASK_TYPES[task.taskType] || TASK_TYPES.study
            const Icon = config.icon
            const done = task.status === 'completed'
            return (
              <li key={task.id} className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleToggle(task)}
                  disabled={busyId === task.id}
                  aria-label={done ? 'Mark incomplete' : 'Mark complete'}
                  className="shrink-0 text-ink-soft transition-colors hover:text-calm disabled:opacity-50 dark:text-fog"
                >
                  {done ? <CheckCircle2 className="h-5 w-5 text-calm" /> : <Circle className="h-5 w-5" />}
                </button>
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${ACCENT_CLASSES[config.accent]}`}>
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                </span>
                <Link
                  to={config.buildPath(task.materialId)}
                  className={`min-w-0 flex-1 truncate text-sm hover:underline ${done ? 'text-ink-soft line-through dark:text-fog' : ''}`}
                >
                  {config.label}: {task.materialName}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
