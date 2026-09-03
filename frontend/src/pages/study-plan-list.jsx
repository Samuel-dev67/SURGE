import * as React from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Plus, CalendarDays } from 'lucide-react'
import { Topbar } from '@/layouts/topbar'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import * as studyPlansApi from '@/features/study-plans/study-plans-api'

/**
 * Sprint 8-14 — Study Planning & Calendar. Lists the student's real
 * study plans (GET /api/study-plans), each with a real progress bar
 * (completedTasks/totalTasks from the plan's own generated schedule —
 * nothing estimated). Empty/loading/error states follow this app's
 * existing conventions (see RecentActivityFeed).
 */
export function StudyPlansPage() {
  const [plans, setPlans] = React.useState([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState(false)

  const load = React.useCallback(() => {
    setLoading(true)
    setError(false)
    return studyPlansApi
      .listStudyPlans()
      .then((data) => setPlans(data.plans))
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [])

  React.useEffect(() => {
    load()
  }, [load])

  return (
    <>
      <Topbar title="Study Plans" />
      <div className="p-6 md:p-8">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <div className="mb-6 flex items-center justify-between">
            <p className="text-sm text-ink-soft dark:text-fog">
              A real schedule built from your subjects, materials, and progress — not a hardcoded calendar.
            </p>
            <Button as={Link} to="/study-plans/new" size="sm">
              <Plus className="h-4 w-4" /> New plan
            </Button>
          </div>

          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-36 animate-pulse rounded-panel bg-ink/5 dark:bg-paper/5" />
              ))}
            </div>
          ) : error ? (
            <Card className="p-6">
              <p className="text-sm font-medium">Couldn't load your study plans</p>
              <p className="mt-1 text-sm text-ink-soft dark:text-fog">Something went wrong on our end.</p>
              <Button variant="outline" size="sm" className="mt-4" onClick={load}>
                Try again
              </Button>
            </Card>
          ) : plans.length === 0 ? (
            <Card>
              <EmptyState
                icon={CalendarDays}
                title="No study plans yet"
                description="Pick what you want to study, set a target date, and get a real schedule built from your own materials and progress."
                actionLabel="Create a study plan"
                actionTo="/study-plans/new"
              />
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {plans.map((plan) => {
                const percent = plan.totalTasks > 0 ? Math.round((plan.completedTasks / plan.totalTasks) * 100) : 0
                return (
                  <Link key={plan.id} to={`/study-plans/${plan.id}`}>
                    <Card className="h-full p-5 transition-colors hover:bg-ink/[0.03] dark:hover:bg-paper/5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-base leading-snug">{plan.title}</h3>
                        <StatusPill status={plan.status} />
                      </div>
                      <p className="mt-1 text-xs text-ink-soft dark:text-fog">
                        Target {new Date(`${plan.target_date}T00:00:00Z`).toLocaleDateString()}
                      </p>
                      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-ink/10 dark:bg-paper/10">
                        <div className="h-full rounded-full bg-calm" style={{ width: `${percent}%` }} />
                      </div>
                      <p className="mt-2 text-xs text-ink-soft dark:text-fog">
                        {plan.completedTasks}/{plan.totalTasks} tasks complete
                      </p>
                    </Card>
                  </Link>
                )
              })}
            </div>
          )}
        </motion.div>
      </div>
    </>
  )
}

function StatusPill({ status }) {
  const classes =
    status === 'active'
      ? 'bg-focus/10 text-focus'
      : status === 'completed'
        ? 'bg-calm/10 text-calm'
        : 'bg-ink/10 text-ink-soft dark:bg-paper/10 dark:text-fog'
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${classes}`}>{status}</span>
}
