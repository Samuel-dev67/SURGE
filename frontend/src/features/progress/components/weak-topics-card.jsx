import { Link } from 'react-router-dom'
import { AlertTriangle, Sparkles } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'

/**
 * Sprint 8-13 — Weak Topics & Recommendations. "Topic" here means
 * "material," the finest grain quiz performance can honestly be tied to
 * in this schema (no per-question topic tag exists) — see
 * getWeakMaterials's doc comment. Recommendations are deterministic
 * (weak quiz average, or not reviewed in a while), per the PRD's own
 * instruction to start with deterministic rules before AI-generated
 * suggestions.
 */
export function WeakTopicsCard({ weakTopics, recommendations, loading }) {
  const hasWeak = weakTopics && weakTopics.length > 0
  const hasRecs = recommendations && recommendations.length > 0

  return (
    <Card className="p-6">
      <h2 className="font-display text-lg">Needs review</h2>

      {loading ? (
        <div className="mt-4 h-24 animate-pulse rounded-lg bg-ink/5 dark:bg-paper/5" />
      ) : !hasWeak && !hasRecs ? (
        <EmptyState
          icon={Sparkles}
          title="Nothing flagged for review"
          description="Once you've taken a few quizzes, materials you're struggling with will show up here."
        />
      ) : (
        <div className="mt-4 space-y-3">
          {(recommendations || []).map((rec, i) => (
            <Link
              key={`${rec.materialId}-${i}`}
              to={`/materials/${rec.materialId}`}
              className="flex items-start gap-3 rounded-lg border border-ink/10 p-3.5 transition-colors hover:bg-ink/[0.03] dark:border-paper/10 dark:hover:bg-paper/5"
            >
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  rec.type === 'weak_topic' ? 'bg-attention/15 text-attention' : 'bg-focus/10 text-focus'
                }`}
              >
                <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{rec.materialName}</p>
                <p className="mt-0.5 text-xs text-ink-soft dark:text-fog">
                  {rec.subjectName ? `${rec.subjectName} · ` : ''}
                  {rec.reason}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Card>
  )
}
