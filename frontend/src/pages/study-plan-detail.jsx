import * as React from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, RefreshCw, Trash2, CheckCircle2, Circle, Loader2, AlertCircle, BookOpen, Folder } from 'lucide-react'
import { Topbar } from '@/layouts/topbar'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import * as studyPlansApi from '@/features/study-plans/study-plans-api'
import { TASK_TYPES, ACCENT_CLASSES } from '@/features/study-plans/plan-options'

function formatDate(dateStr) {
  return new Date(`${dateStr}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

/**
 * Sprint 8-14 — Study Plan detail. Renders exactly what
 * GET /api/study-plans/:id returns: the plan header, what it covers
 * (real subject/material references, each linking to the real material
 * experience per Part 2), and its generated schedule grouped by real
 * calendar date, with a real mark-complete toggle per task
 * (PATCH .../tasks/:taskId) and a real "rebuild schedule" action
 * (POST .../regenerate) rather than a client-only checkbox.
 */
export function StudyPlanDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [plan, setPlan] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState(false)
  const [regenerating, setRegenerating] = React.useState(false)
  const [busyTaskId, setBusyTaskId] = React.useState(null)

  const load = React.useCallback(() => {
    setLoading(true)
    setError(false)
    return studyPlansApi
      .getStudyPlan(id)
      .then((data) => setPlan(data.plan))
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [id])

  React.useEffect(() => {
    load()
  }, [load])

  async function handleToggleTask(task) {
    setBusyTaskId(task.id)
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed'
    try {
      await studyPlansApi.updateTaskStatus(id, task.id, nextStatus)
      setPlan((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)),
        completedTasks: prev.completedTasks + (nextStatus === 'completed' ? 1 : -1),
      }))
    } catch {
      // Best-effort UI update failed to persist — reload from the server
      // rather than leave the checkbox showing a state that didn't save.
      load()
    } finally {
      setBusyTaskId(null)
    }
  }

  async function handleRegenerate() {
    setRegenerating(true)
    try {
      const { plan: updated } = await studyPlansApi.regenerateStudyPlan(id)
      setPlan(updated)
    } catch {
      // leave the existing plan on screen; the button is safe to retry
    } finally {
      setRegenerating(false)
    }
  }

  async function handleStatusChange(status) {
    try {
      const { plan: updated } = await studyPlansApi.updateStudyPlanStatus(id, status)
      setPlan(updated)
    } catch {
      // leave the plan as-is; the buttons are safe to retry
    }
  }

  async function handleDelete() {
    if (!window.confirm('Delete this study plan? This cannot be undone.')) return
    try {
      await studyPlansApi.deleteStudyPlan(id)
      navigate('/study-plans')
    } catch {
      // leave the plan on screen if deletion failed server-side
    }
  }

  if (loading) {
    return (
      <>
        <Topbar title="Study Plan" />
        <div className="flex items-center justify-center p-16 text-ink-soft dark:text-fog">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      </>
    )
  }

  if (error || !plan) {
    return (
      <>
        <Topbar title="Study Plan" />
        <div className="p-6 md:p-8">
          <Card className="p-6 text-center">
            <p className="text-sm font-medium">Couldn't load this study plan</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={load}>
              Try again
            </Button>
          </Card>
        </div>
      </>
    )
  }

  const tasksByDate = new Map()
  for (const task of plan.tasks) {
    if (!tasksByDate.has(task.scheduledDate)) tasksByDate.set(task.scheduledDate, [])
    tasksByDate.get(task.scheduledDate).push(task)
  }
  const dates = [...tasksByDate.keys()].sort()
  const percent = plan.totalTasks > 0 ? Math.round((plan.completedTasks / plan.totalTasks) * 100) : 0

  return (
    <>
      <Topbar title="Study Plan" />
      <div className="mx-auto max-w-3xl space-y-6 p-6 md:p-8">
        <Link to="/study-plans" className="inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink dark:text-fog dark:hover:text-paper">
          <ArrowLeft className="h-4 w-4" /> All plans
        </Link>

        <Card className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-xl">{plan.title}</h1>
              <p className="mt-1 text-sm text-ink-soft dark:text-fog">
                {new Date(`${plan.startDate}T00:00:00Z`).toLocaleDateString()} → {new Date(`${plan.targetDate}T00:00:00Z`).toLocaleDateString()} ·{' '}
                {plan.minutesPerDay} min/day
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {plan.status === 'active' && (
                <Button variant="outline" size="sm" onClick={handleRegenerate} disabled={regenerating}>
                  <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} /> Rebuild schedule
                </Button>
              )}
              {plan.status !== 'completed' && (
                <Button variant="outline" size="sm" onClick={() => handleStatusChange('completed')}>
                  Mark complete
                </Button>
              )}
              {plan.status !== 'archived' && (
                <Button variant="outline" size="sm" onClick={() => handleStatusChange('archived')}>
                  Archive
                </Button>
              )}
              <Button variant="destructive" size="sm" onClick={handleDelete}>
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            </div>
          </div>

          <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-ink/10 dark:bg-paper/10">
            <div className="h-full rounded-full bg-calm" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-2 text-xs text-ink-soft dark:text-fog">
            {plan.completedTasks}/{plan.totalTasks} tasks complete
          </p>
        </Card>

        <Card className="p-6">
          <h2 className="font-display text-lg">What this plan covers</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {plan.items.map((item) => (
              <Link
                key={item.id}
                to={item.materialId ? `/materials/${item.materialId}` : `/subjects/${item.subjectId}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-ink/10 px-3 py-1.5 text-xs transition-colors hover:bg-ink/[0.03] dark:border-paper/10 dark:hover:bg-paper/5"
              >
                {item.materialId ? <BookOpen className="h-3.5 w-3.5" /> : <Folder className="h-3.5 w-3.5" />}
                {item.materialId ? item.materialName : item.subjectName}
              </Link>
            ))}
          </div>
        </Card>

        <Card>
          <div className="border-b border-ink/10 px-6 py-4 dark:border-paper/10">
            <h2 className="font-display text-lg">Schedule</h2>
          </div>
          {dates.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <AlertCircle className="h-8 w-8 text-ink-soft dark:text-fog" />
              <p className="mt-3 text-sm font-medium">No tasks scheduled</p>
              <p className="mt-1 max-w-xs text-sm text-ink-soft dark:text-fog">
                There wasn't enough available time to fit anything before the target date. Try rebuilding with more days or minutes.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-ink/10 dark:divide-paper/10">
              {dates.map((date) => (
                <li key={date} className="px-6 py-4">
                  <p className="mb-2 text-xs font-medium text-ink-soft dark:text-fog">{formatDate(date)}</p>
                  <ul className="space-y-2">
                    {tasksByDate.get(date).map((task) => {
                      const config = TASK_TYPES[task.taskType] || TASK_TYPES.study
                      const Icon = config.icon
                      const done = task.status === 'completed'
                      return (
                        <li key={task.id} className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => handleToggleTask(task)}
                            disabled={busyTaskId === task.id}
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
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
