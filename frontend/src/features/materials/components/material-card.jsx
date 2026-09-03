import * as React from 'react'
import { Link } from 'react-router-dom'
import { MoreVertical, Pencil, Trash2, Download } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { FileTypeBadge } from './file-type-badge'
import { StatusBadge } from '@/components/ui/status-badge'
import { getMaterialDisplayIcon, formatFileSize } from '../material-options'
import { formatRelativeTime } from '@/lib/utils'

/**
 * "Pending" and "completed" states are quiet by design — pending is
 * transient (upload triggers processing automatically) and completed is
 * just the normal, unremarkable end state. Only "processing" (subtle
 * loading) and "failed" (friendly error) need to say anything. Sprint
 * 8-6: renders through the shared StatusBadge so this matches the
 * Material detail page and the Dashboard's recent-materials list.
 */
function ProcessingStatus({ status, error }) {
  if (status !== 'processing' && status !== 'failed') return null
  return (
    <span className="mt-1.5 inline-block" title={status === 'failed' ? error || undefined : undefined}>
      <StatusBadge status={status} />
    </span>
  )
}

export function MaterialCard({ material, onRename, onDelete, onDownload }) {
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [downloading, setDownloading] = React.useState(false)
  const menuRef = React.useRef(null)
  const Icon = getMaterialDisplayIcon(material)

  React.useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  async function handleDownloadClick() {
    setMenuOpen(false)
    setDownloading(true)
    try {
      await onDownload?.(material)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Card className="group relative flex items-start gap-3 p-4 transition-colors hover:border-indigo/40">
      <Link to={`/materials/${material.id}`} className="flex min-w-0 flex-1 items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo/10 text-indigo">
          <Icon className="h-5 w-5" strokeWidth={1.75} />
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate pr-6 text-sm font-medium">{material.original_filename}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-xs text-ink-soft dark:text-fog">
            <FileTypeBadge mimeType={material.mime_type} sourceType={material.source_type} />
            <span>{formatFileSize(material.file_size)}</span>
            <span>·</span>
            <span>Uploaded {formatRelativeTime(material.created_at)}</span>
          </div>
          <ProcessingStatus status={material.processing_status} error={material.processing_error} />
        </div>
      </Link>

      <div className="absolute right-3 top-3" ref={menuRef}>
        <button
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setMenuOpen((o) => !o)
          }}
          aria-label="Material options"
          className="flex h-7 w-7 items-center justify-center rounded-full text-ink-soft opacity-0 transition-opacity hover:bg-ink/5 group-hover:opacity-100 dark:text-fog dark:hover:bg-paper/10"
        >
          <MoreVertical className="h-4 w-4" />
        </button>

        {menuOpen && (
          <div className="absolute right-0 top-8 z-10 w-40 overflow-hidden rounded-lg border border-ink/10 bg-paper py-1.5 shadow-lg dark:border-paper/10 dark:bg-charcoal-raised">
            <button
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                handleDownloadClick()
              }}
              disabled={downloading}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-ink/5 disabled:opacity-50 dark:hover:bg-paper/10"
            >
              <Download className="h-3.5 w-3.5" /> {downloading ? 'Preparing…' : 'Download'}
            </button>
            <button
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setMenuOpen(false)
                onRename?.(material)
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-ink/5 dark:hover:bg-paper/10"
            >
              <Pencil className="h-3.5 w-3.5" /> Rename
            </button>
            <button
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setMenuOpen(false)
                onDelete?.(material)
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-error transition-colors hover:bg-error-soft dark:text-error dark:hover:bg-error/15"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          </div>
        )}
      </div>
    </Card>
  )
}
