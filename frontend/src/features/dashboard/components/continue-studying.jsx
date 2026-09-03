import { Link } from 'react-router-dom'
import { Sparkles, MessageSquare, FileText, ArrowRight } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { formatRelativeTime } from '@/lib/utils'

const MAX_ITEMS = 4

/**
 * Sprint 8-6 originally approximated this from two proxy signals (recent
 * conversations + recently-uploaded materials) since there was no
 * last-accessed tracking in the schema. Sprint 8-7 adds a real one
 * (study_activity, see migration 0010) — `recentActivity` items carry a
 * genuine "last studied" timestamp per material instead of upload time.
 * Conversations remain a second real signal (an AI chat is its own kind
 * of "where you left off"). Nothing here is invented: every timestamp is
 * either a real activity event, a real conversation update, or — only
 * for materials with no activity logged yet — the real upload time.
 */
export function ContinueStudying({ conversations, materials, recentActivity, subjectsById, loading }) {
  const items = buildContinueItems(conversations, materials, recentActivity, subjectsById)

  return (
    <Card>
      <div className="border-b border-ink/10 px-6 py-4 dark:border-paper/10">
        <h2 className="font-display text-lg">Continue studying</h2>
      </div>

      {loading ? (
        <div className="space-y-3 p-6">
          {[0, 1].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-ink/5 dark:bg-paper/5" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="Nothing to continue yet"
          description="Upload your first set of notes and StudyGen AI will pick up right where you left off next time."
          actionLabel="Upload material"
          actionTo="/subjects"
        />
      ) : (
        <ul className="divide-y divide-ink/10 dark:divide-paper/10">
          {items.map((item) => (
            <li key={`${item.type}-${item.id}`}>
              <Link
                to={item.to}
                className="flex items-center gap-4 px-6 py-4 transition-colors hover:bg-ink/[0.03] dark:hover:bg-paper/5"
              >
                <span
                  className={
                    item.type === 'conversation'
                      ? 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-creative/10 text-creative'
                      : 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-focus/10 text-focus'
                  }
                >
                  {item.type === 'conversation' ? (
                    <MessageSquare className="h-4 w-4" strokeWidth={1.75} />
                  ) : (
                    <FileText className="h-4 w-4" strokeWidth={1.75} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.title}</p>
                  <p className="mt-0.5 truncate text-xs text-ink-soft dark:text-fog">
                    {item.subtitle} · {formatRelativeTime(item.timestamp)}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-ink-soft dark:text-fog" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function buildContinueItems(conversations = [], materials = [], recentActivity = [], subjectsById = {}) {
  const conversationItems = conversations.slice(0, MAX_ITEMS).map((c) => ({
    type: 'conversation',
    id: c.id,
    title: c.title || 'Untitled conversation',
    subtitle: subjectsById[c.subject_id]?.name || 'AI chat',
    timestamp: c.updated_at,
    to: `/chat?subjectId=${c.subject_id}&conversationId=${c.id}`,
  }))

  // Real per-material "last studied" timestamps (study_activity), keyed
  // by material id — this is what makes material recency accurate now
  // instead of falling back to upload time for every material.
  const activityByMaterialId = new Map(recentActivity.map((a) => [a.materialId, a]))

  const materialsById = new Map(materials.map((m) => [m.id, m]))

  // Prefer materials with a real logged activity event (most-recently-
  // studied first); only fall back to "recently uploaded, never yet
  // studied" materials to fill remaining slots, so a pile of untouched
  // uploads can't crowd out materials the student has actually engaged
  // with.
  const studiedMaterialItems = recentActivity
    .filter((a) => materialsById.has(a.materialId))
    .slice(0, MAX_ITEMS)
    .map((a) => ({
      type: 'material',
      id: a.materialId,
      title: a.materialName,
      subtitle: a.subjectName || subjectsById[a.subjectId]?.name || 'Study material',
      timestamp: a.lastActivityAt,
      to: `/materials/${a.materialId}`,
    }))

  const uploadedMaterialItems = materials
    .filter((m) => m.processing_status === 'completed' && !activityByMaterialId.has(m.id))
    .slice(0, MAX_ITEMS)
    .map((m) => ({
      type: 'material',
      id: m.id,
      title: m.original_filename,
      subtitle: subjectsById[m.subject_id]?.name || 'Study material',
      timestamp: m.created_at,
      to: `/materials/${m.id}`,
    }))

  return [...conversationItems, ...studiedMaterialItems, ...uploadedMaterialItems]
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, MAX_ITEMS)
}
