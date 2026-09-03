import { Link } from 'react-router-dom'
import { Sparkles, AlertCircle, RefreshCw, ArrowRight } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Button } from '@/components/ui/button'
import { getLearningPriorityConfig, getRecommendationAction, ACCENT_CLASSES } from '@/features/progress/learning-priority-options'

/**
 * Sprint 8-20 — Learning Intelligence, Dashboard placement (brief's
 * "Recommended for you" section). A small, real list from
 * GET /api/study/learning-priorities — weak quiz performance, stale
 * materials, never-studied materials, and due-or-overdue study-plan
 * tasks, combined and deterministically scored (see
 * study-activity-service.js's getLearningPriorities()).
 *
 * Three real states, per the sprint's UX requirements:
 *   - loading: skeleton rows, same convention as every other dashboard card
 *   - empty: a genuine "not enough history yet" message — never a
 *     fabricated "you're all caught up" claim when the real reason is
 *     "you haven't studied anything yet"
 *   - error: a real failed-fetch state with retry, same pattern as
 *     RecentActivityFeed's error/retry on this same page — never
 *     silently collapsed into the empty state (a fetch failure and "no
 *     recommendations" mean very different things to the student)
 */
export function RecommendedForYou({ items, loading, error, onRetry, hasAnyMaterials }) {
  return (
    <Card className="p-6">
      <h2 className="font-display text-lg">Recommended for you</h2>

      {loading ? (
        <div className="mt-4 space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-lg bg-ink/5 dark:bg-paper/5" />
          ))}
        </div>
      ) : error ? (
        <div className="mt-4 flex flex-col items-center gap-2 py-6 text-center">
          <AlertCircle className="h-6 w-6 text-error" strokeWidth={1.75} />
          <p className="text-sm text-ink-soft dark:text-fog">Couldn't load your recommendations.</p>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title={hasAnyMaterials ? "Nothing flagged right now" : 'Keep studying to unlock personalized recommendations'}
          description={
            hasAnyMaterials
              ? 'Materials you neglect, do poorly on quizzes, or leave incomplete in a study plan will show up here.'
              : 'Upload a material and take a quiz or two — recommendations are built from your real activity, not guesses.'
          }
        />
      ) : (
        <div className="mt-4 space-y-2.5">
          {items.map((rec) => {
            const config = getLearningPriorityConfig(rec.type)
            const Icon = config.icon
            // Sprint 8-21: routes to the actual existing page the
            // recommendation reason implies (Smart Study/Quiz/Flashcards),
            // not always Material Detail — see getRecommendationAction().
            const action = getRecommendationAction(rec)
            return (
              <Link
                key={rec.materialId}
                to={action.to}
                className="flex items-start gap-3 rounded-lg border border-ink/10 p-3.5 transition-colors hover:bg-ink/[0.03] dark:border-paper/10 dark:hover:bg-paper/5"
              >
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${ACCENT_CLASSES[config.accent]}`}>
                  <Icon className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{rec.materialName}</p>
                  <p className="mt-0.5 text-xs text-ink-soft dark:text-fog">
                    {rec.subjectName ? `${rec.subjectName} · ` : ''}
                    {rec.reason}
                  </p>
                </div>
                <span className="mt-0.5 flex shrink-0 items-center gap-1 text-xs font-medium text-indigo">
                  {action.label}
                  <ArrowRight className="h-3 w-3" />
                </span>
              </Link>
            )
          })}
        </div>
      )}
    </Card>
  )
}
