import { BookPlus } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeader } from '@/components/ui/section-header'
import { SubjectCard } from '@/features/subjects/components/subject-card'

const MAX_ITEMS = 4

/**
 * Sprint 8-6. Reuses SubjectCard as-is (same colors/icons/material-count
 * logic as the Subjects page) rather than a parallel dashboard-only
 * subject component — one subject card implementation, two places it
 * renders. Sorted by most-recently-updated, same ordering the backend
 * already returns from GET /api/subjects.
 */
export function DashboardSubjects({ subjects, materialCounts, loading }) {
  const recent = subjects.slice(0, MAX_ITEMS)

  return (
    <div>
      <SectionHeader
        title="Your subjects"
        actionLabel={subjects.length > MAX_ITEMS ? 'See all' : undefined}
        actionTo={subjects.length > MAX_ITEMS ? '/subjects' : undefined}
      />

      <div className="mt-3">
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-panel bg-ink/5 dark:bg-paper/5" />
            ))}
          </div>
        ) : recent.length === 0 ? (
          <div className="rounded-panel border border-ink/10 bg-paper-dim/40 dark:border-paper/10 dark:bg-charcoal-raised">
            <EmptyState
              icon={BookPlus}
              title="No subjects yet"
              description="Create your first subject to start organizing your study materials."
              actionLabel="Create subject"
              actionTo="/subjects"
            />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recent.map((subject) => (
              <SubjectCard key={subject.id} subject={subject} materialCount={materialCounts[subject.id]} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
