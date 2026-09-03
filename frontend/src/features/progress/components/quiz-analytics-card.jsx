import { HelpCircle } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'

/**
 * Sprint 8-13 — Quiz Analytics. Every number here is a real aggregate
 * over quiz_completed rows (GET /api/study/quiz-analytics) — no
 * fabricated historical attempts, and no metric this schema can't
 * actually back (see getQuizAnalytics's doc comment). The trend row
 * shows the real last-N attempts in order, not a smoothed/synthetic line.
 */
export function QuizAnalyticsCard({ analytics, loading }) {
  return (
    <Card className="p-6">
      <h2 className="font-display text-lg">Quiz analytics</h2>

      {loading ? (
        <div className="mt-4 h-24 animate-pulse rounded-lg bg-ink/5 dark:bg-paper/5" />
      ) : !analytics || analytics.quizzesCompleted === 0 ? (
        <EmptyState
          icon={HelpCircle}
          title="No quizzes completed yet"
          description="Take a quiz on any ready material to start seeing your performance here."
        />
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Quizzes completed" value={analytics.quizzesCompleted} />
            <Stat label="Average score" value={`${analytics.averageScorePercent}%`} />
            <Stat label="Best score" value={`${analytics.bestScorePercent}%`} />
            <Stat label="Questions attempted" value={analytics.totalQuestionsAttempted} />
          </div>

          {analytics.recentTrend.length > 0 && (
            <div className="mt-6">
              <p className="mb-2 text-xs font-medium text-ink-soft dark:text-fog">Recent attempts</p>
              <div className="flex items-end gap-1.5">
                {analytics.recentTrend.map((attempt, i) => (
                  <div key={i} className="flex flex-1 flex-col items-center gap-1" title={`${attempt.percent}%`}>
                    <div className="flex h-16 w-full items-end rounded bg-ink/5 dark:bg-paper/5">
                      <div
                        className={`w-full rounded ${attempt.percent >= 70 ? 'bg-calm' : 'bg-attention'}`}
                        style={{ height: `${Math.max(attempt.percent, 4)}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-ink-soft dark:text-fog">{attempt.percent}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {analytics.byMaterial.length > 0 && (
            <div className="mt-6">
              <p className="mb-2 text-xs font-medium text-ink-soft dark:text-fog">By material</p>
              <ul className="divide-y divide-ink/10 dark:divide-paper/10">
                {analytics.byMaterial.map((m) => (
                  <li key={m.materialId} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm">{m.materialName}</p>
                      <p className="text-xs text-ink-soft dark:text-fog">
                        {m.attempts} attempt{m.attempts === 1 ? '' : 's'}
                        {m.subjectName ? ` · ${m.subjectName}` : ''}
                      </p>
                    </div>
                    <span className={`shrink-0 text-sm font-medium ${m.averagePercent >= 70 ? 'text-calm' : 'text-attention'}`}>
                      {m.averagePercent}%
                    </span>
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
