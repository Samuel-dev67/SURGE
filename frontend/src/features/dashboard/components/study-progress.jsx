import { Link } from 'react-router-dom'
import { HelpCircle, Layers, BookOpenCheck, Flame } from 'lucide-react'
import { Card } from '@/components/ui/card'

/**
 * Sprint 8-7 — "Study Progress, lightweight version" (brief section 9).
 * Real counts from study_activity: quizzes completed, flashcard
 * sessions completed, distinct materials studied. If these numbers are
 * all zero, that's the honest state for a new account — no placeholder/
 * sample data shown.
 *
 * Sprint 8-13: adds a real streak stat. Sprint 8-7/8-9 explicitly
 * refused to add one because no activity log existed yet to back it —
 * it does now (every study action has written a timestamped
 * study_activity row since Sprint 8-7), so a day-streak computed from
 * distinct calendar days is a genuine, non-fabricated number. See
 * getStudyStreak() (backend) for exactly how it's computed and its
 * documented UTC-day-boundary limitation. Also links through to the
 * full Progress page (quiz/flashcard analytics, weak topics,
 * recommendations) rather than duplicating all of that here.
 */
export function StudyProgress({ stats, streak, loading }) {
  const items = [
    { key: 'quizzesCompleted', label: 'Quizzes completed', icon: HelpCircle, accent: 'energy' },
    { key: 'flashcardSessionsCompleted', label: 'Flashcard sessions', icon: Layers, accent: 'creative' },
    { key: 'materialsStudied', label: 'Materials studied', icon: BookOpenCheck, accent: 'calm' },
  ]

  const ACCENT_CLASSES = {
    energy: 'bg-energy/10 text-energy',
    creative: 'bg-creative/10 text-creative',
    calm: 'bg-calm/10 text-calm',
  }

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg">Study progress</h2>
        <Link to="/progress" className="text-xs font-medium text-indigo hover:underline">
          View full progress →
        </Link>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-4">
        {items.map(({ key, label, icon: Icon, accent }) => (
          <div key={key} className="flex items-center gap-3">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${ACCENT_CLASSES[accent]}`}>
              <Icon className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <p className="font-display text-xl">{loading ? '—' : stats?.[key] ?? 0}</p>
              <p className="text-xs text-ink-soft dark:text-fog">{label}</p>
            </div>
          </div>
        ))}
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-attention/15 text-attention">
            <Flame className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <p className="font-display text-xl">{loading ? '—' : streak?.currentStreak ?? 0}</p>
            <p className="text-xs text-ink-soft dark:text-fog">Day streak</p>
          </div>
        </div>
      </div>
    </Card>
  )
}
