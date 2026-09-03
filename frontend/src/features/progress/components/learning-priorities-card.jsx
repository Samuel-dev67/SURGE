import { Link } from 'react-router-dom'
import { Sparkles, AlertCircle, RefreshCw, ArrowRight } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Button } from '@/components/ui/button'
import { getLearningPriorityConfig, getRecommendationAction, ACCENT_CLASSES } from '@/features/progress/learning-priority-options'

/**
 * Sprint 8-20 — Learning Intelligence, Progress page placement (brief's
 * "Learning Priorities" section suggestion). Distinct from this page's
 * existing "Needs Review" card (Sprint 8-13's WeakTopicsCard, unchanged):
 * that one shows two simple categories in a fixed order; this one shows
 * the full scored, explainable ranking across all four real signals —
 * weak quiz performance, staleness, never-studied materials, and
 * due-or-overdue study-plan tasks — see study-activity-service.js's
 * getLearningPriorities().
 *
 * The priority score itself is intentionally NOT shown as a raw number
 * in the UI (per the brief's "don't expose internal scoring formulas
 * unless useful") — only the ordering and the plain-language reason it
 * produced.
 */
export function LearningPrioritiesCard({ items, loading, error, onRetry }) {
  return (
    <Card className="p-6">
      <h2 className="font-display text-lg">Learning priorities</h2>
      <p className="mt-1 text-xs text-ink-soft dark:text-fog">
        Ranked from your real quiz scores, study history, and plan tasks — not guessed.
      </p>

      {loading ? (
        <div className="mt-4 space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-lg bg-ink/5 dark:bg-paper/5" />
          ))}
        </div>
      ) : error ? (
        <div className="mt-4 flex flex-col items-center gap-2 py-6 text-center">
          <AlertCircle className="h-6 w-6 text-error" strokeWidth={1.75} />
          <p className="text-sm text-ink-soft dark:text-fog">Couldn't load learning priorities.</p>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="Keep studying to unlock personalized recommendations"
          description="Once you've uploaded a few materials and taken some quizzes, this list will rank what to study next."
        />
      ) : (
        <ol className="mt-4 space-y-2.5">
          {items.map((rec, i) => {
            const config = getLearningPriorityConfig(rec.type)
            const Icon = config.icon
            // Sprint 8-21: routes to the actual existing page the
            // recommendation reason implies (Smart Study/Quiz/Flashcards),
            // not always Material Detail — see getRecommendationAction().
            const action = getRecommendationAction(rec)
            return (
              <li key={rec.materialId}>
                <Link
                  to={action.to}
                  className="flex items-start gap-3 rounded-lg border border-ink/10 p-3.5 transition-colors hover:bg-ink/[0.03] dark:border-paper/10 dark:hover:bg-paper/5"
                >
                  <span className="mt-0.5 w-4 shrink-0 text-center text-xs font-medium text-ink-soft dark:text-fog">
                    {i + 1}
                  </span>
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
              </li>
            )
          })}
        </ol>
      )}
    </Card>
  )
}
