import { Flame } from 'lucide-react'
import { Card } from '@/components/ui/card'

/**
 * Sprint 8-13. Real day-streak from GET /api/study/streak — every day in
 * `last7Days` is a real distinct calendar day with at least one logged
 * study_activity event, not a fabricated/sample sequence. See
 * getStudyStreak()'s doc comment (backend) for the UTC-day-boundary
 * limitation this is built on.
 */
export function StreakCard({ streak, loading }) {
  return (
    <Card className="p-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-energy/10 text-energy">
          <Flame className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <div>
          <p className="font-display text-2xl">
            {loading ? '—' : streak?.currentStreak ?? 0}
            <span className="ml-1.5 text-sm font-normal text-ink-soft dark:text-fog">
              day{streak?.currentStreak === 1 ? '' : 's'}
            </span>
          </p>
          <p className="text-xs text-ink-soft dark:text-fog">Current streak</p>
        </div>
      </div>

      {!loading && streak?.last7Days && (
        <div className="mt-5 flex justify-between gap-1">
          {streak.last7Days.map((day) => (
            <div key={day.date} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="text-[11px] text-ink-soft dark:text-fog">{day.label}</span>
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                  day.studied
                    ? 'bg-energy text-paper'
                    : 'bg-ink/5 text-ink-soft dark:bg-paper/10 dark:text-fog'
                }`}
              >
                {day.studied ? '✓' : ''}
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
