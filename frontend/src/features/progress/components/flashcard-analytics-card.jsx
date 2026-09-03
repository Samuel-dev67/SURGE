import { Layers } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { formatRelativeTime } from '@/lib/utils'

/**
 * Sprint 8-13 — Flashcard Reviews. Real aggregates over
 * flashcard_session_completed rows (GET /api/study/flashcard-analytics).
 * No confidence rating is shown because none exists anywhere in this
 * app's data (see getFlashcardAnalytics's doc comment) — metrics stop at
 * sessions/cards reviewed rather than fabricating a mastery signal.
 */
export function FlashcardAnalyticsCard({ analytics, loading }) {
  return (
    <Card className="p-6">
      <h2 className="font-display text-lg">Flashcard reviews</h2>

      {loading ? (
        <div className="mt-4 h-24 animate-pulse rounded-lg bg-ink/5 dark:bg-paper/5" />
      ) : !analytics || analytics.sessionsCompleted === 0 ? (
        <EmptyState
          icon={Layers}
          title="No flashcard sessions yet"
          description="Review a flashcard deck on any ready material to start seeing your activity here."
        />
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Stat label="Sessions completed" value={analytics.sessionsCompleted} />
            <Stat label="Cards reviewed" value={analytics.cardsReviewed} />
            <Stat label="Last reviewed" value={analytics.lastReviewedAt ? formatRelativeTime(analytics.lastReviewedAt) : '—'} />
          </div>

          {analytics.byMaterial.length > 0 && (
            <div className="mt-6">
              <p className="mb-2 text-xs font-medium text-ink-soft dark:text-fog">By material</p>
              <ul className="divide-y divide-ink/10 dark:divide-paper/10">
                {analytics.byMaterial.map((m) => (
                  <li key={m.materialId} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm">{m.materialName}</p>
                      <p className="text-xs text-ink-soft dark:text-fog">
                        {m.sessions} session{m.sessions === 1 ? '' : 's'}
                        {m.subjectName ? ` · ${m.subjectName}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-medium text-creative">{m.cardsReviewed} cards</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </Card>
  )
}

function Stat({ label, value }) {
  return (
    <div>
      <p className="font-display text-xl">{value}</p>
      <p className="text-xs text-ink-soft dark:text-fog">{label}</p>
    </div>
  )
}
