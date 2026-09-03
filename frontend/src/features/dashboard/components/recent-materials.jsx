import { Link } from 'react-router-dom'
import { FileText } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeader } from '@/components/ui/section-header'
import { FileTypeBadge } from '@/features/materials/components/file-type-badge'
import { StatusBadge } from '@/components/ui/status-badge'
import { getMaterialDisplayIcon, formatFileSize } from '@/features/materials/material-options'
import { formatRelativeTime } from '@/lib/utils'

const MAX_ITEMS = 5

/** Sprint 8-6 — replaces the old placeholder "Recent uploads" empty card
 *  with the real materials list (reuses GET /api/materials, no new
 *  backend work), sorted newest-first. */
export function RecentMaterials({ materials, subjectsById, loading }) {
  const recent = [...materials]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, MAX_ITEMS)

  return (
    <Card>
      <div className="border-b border-ink/10 px-6 py-4 dark:border-paper/10">
        <SectionHeader title="Recent materials" actionLabel="See all" actionTo="/subjects" />
      </div>

      {loading ? (
        <div className="space-y-3 p-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-lg bg-ink/5 dark:bg-paper/5" />
          ))}
        </div>
      ) : recent.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No uploads yet"
          description="Files you upload will show up here for quick access."
          actionLabel="Upload material"
          actionTo="/subjects"
        />
      ) : (
        <ul className="divide-y divide-ink/10 dark:divide-paper/10">
          {recent.map((material) => {
            const Icon = getMaterialDisplayIcon(material)
            return (
              <li key={material.id}>
                <Link
                  to={`/materials/${material.id}`}
                  className="flex items-center gap-3 px-6 py-3.5 transition-colors hover:bg-ink/[0.03] dark:hover:bg-paper/5"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo/10 text-indigo">
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{material.original_filename}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-ink-soft dark:text-fog">
                      <FileTypeBadge mimeType={material.mime_type} sourceType={material.source_type} />
                      <span>{subjectsById[material.subject_id]?.name || 'Unfiled'}</span>
                      <span>·</span>
                      <span>{formatFileSize(material.file_size)}</span>
                      <span>·</span>
                      <span>{formatRelativeTime(material.created_at)}</span>
                    </div>
                  </div>
                  {(material.processing_status === 'processing' || material.processing_status === 'failed') && (
                    <StatusBadge status={material.processing_status} />
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
