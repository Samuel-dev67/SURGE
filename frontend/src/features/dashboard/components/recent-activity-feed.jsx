import { Link } from 'react-router-dom'
import { FileText, Sparkles, HelpCircle, Layers, GraduationCap, AlertCircle, History } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { formatRelativeTime } from '@/lib/utils'

/**
 * Sprint 8-9 — "Recent Activity" (brief: dashboard section). Renders the
 * real event-by-event study_activity log from GET /api/study/feed — one
 * line per real event, in the student's own words, not a dedupe/rollup
 * like ContinueStudying (which intentionally collapses repeat activity
 * on one material into a single "pick up here" entry). This is the
 * companion piece: "here's what you actually did," not "here's where to
 * go next."
 *
 * Every event type this renders is one of the real activity types
 * migration 0010 defines — material_viewed, summary_generated,
 * quiz_completed, flashcard_session_completed — plus
 * study_session_completed (Sprint 8-12, migration 0012, Smart Study).
 * There is currently no real signal for "uploaded a material" or
 * "started a chat" (see SPRINT_HISTORY.md's Sprint 8-9 entry), so this
 * feed doesn't claim to show those.
 */
const TYPE_CONFIG = {
  material_viewed: { icon: FileText, accent: 'focus' },
  summary_generated: { icon: Sparkles, accent: 'creative' },
  quiz_completed: { icon: HelpCircle, accent: 'energy' },
  flashcard_session_completed: { icon: Layers, accent: 'creative' },
  study_session_completed: { icon: GraduationCap, accent: 'focus' },
}

const ACCENT_CLASSES = {
  focus: 'bg-focus/10 text-focus',
  energy: 'bg-energy/10 text-energy',
  creative: 'bg-creative/10 text-creative',
}

function describeActivity(item) {
  const name = item.materialName || 'a material'
  switch (item.activityType) {
    case 'material_viewed':
      return `Opened ${name}`
    case 'summary_generated':
      return `Generated a summary for ${name}`
    case 'quiz_completed':
      return Number.isInteger(item.scoreTotal)
        ? `Completed a quiz on ${name} — ${item.score}/${item.scoreTotal}`
        : `Completed a quiz on ${name}`
    case 'flashcard_session_completed':
      return item.itemCount
        ? `Reviewed ${item.itemCount} flashcards from ${name}`
        : `Reviewed flashcards from ${name}`
    case 'study_session_completed':
      return Number.isInteger(item.scoreTotal)
        ? `Completed a Smart Study session on ${name} — ${item.score}/${item.scoreTotal}`
        : `Completed a Smart Study session on ${name}`
    default:
      return `Studied ${name}`
  }
}

export function RecentActivityFeed({ items, loading, error, onRetry }) {
  return (
    <Card>
      <div className="border-b border-ink/10 px-6 py-4 dark:border-paper/10">
        <h2 className="font-display text-lg">Recent activity</h2>
      </div>

      {loading ? (
        <div className="space-y-3 p-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-ink/5 dark:bg-paper/5" />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-error-soft text-error dark:bg-error/15">
            <AlertCircle className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <p className="mt-4 text-sm font-medium">Couldn't load recent activity</p>
          <p className="mt-1 max-w-xs text-sm text-ink-soft dark:text-fog">
            Something went wrong on our end. Your study history is safe — try again in a moment.
          </p>
          {onRetry && (
            <Button variant="outline" size="sm" className="mt-5" onClick={onRetry}>
              Try again
            </Button>
          )}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={History}
          title="No activity yet"
          description="Generate a summary, take a quiz, or review some flashcards — what you do shows up here."
        />
      ) : (
        <ul className="divide-y divide-ink/10 dark:divide-paper/10">
          {items.map((item) => {
            const config = TYPE_CONFIG[item.activityType] || TYPE_CONFIG.material_viewed
            const Icon = config.icon
            return (
              <li key={item.id}>
                <Link
                  to={item.materialId ? `/materials/${item.materialId}` : '#'}
                  className="flex items-center gap-4 px-6 py-3.5 transition-colors hover:bg-ink/[0.03] dark:hover:bg-paper/5"
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${ACCENT_CLASSES[config.accent]}`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{describeActivity(item)}</p>
                    <p className="mt-0.5 truncate text-xs text-ink-soft dark:text-fog">
                      {item.subjectName ? `${item.subjectName} · ` : ''}
                      {formatRelativeTime(item.createdAt)}
                    </p>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
