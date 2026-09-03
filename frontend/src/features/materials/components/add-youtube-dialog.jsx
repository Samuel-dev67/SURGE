import * as React from 'react'
import { CheckCircle2, Video } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { importYoutubeMaterial } from '../materials-api'

/**
 * Sprint 8-18: YouTube Sources. Mirrors UploadDialog's idle/loading/
 * success/error state machine (same conventions, different input) rather
 * than inventing a new pattern for "add a source." Client-side
 * validation here is a courtesy only (catches an obviously-empty or
 * non-YouTube-looking string before a round trip) — the backend
 * (extractVideoId in youtube-source-service.js) is the real, load-
 * bearing validator and never trusts this.
 */
function looksLikeYoutubeUrl(value) {
  try {
    const url = new URL(value.trim())
    const host = url.hostname.toLowerCase().replace(/^www\.|^m\.|^music\./, '')
    return host === 'youtube.com' || host === 'youtu.be'
  } catch {
    return false
  }
}

export function AddYoutubeDialog({ open, onClose, subjectId, onImported }) {
  const [url, setUrl] = React.useState('')
  const [status, setStatus] = React.useState('idle') // idle | importing | success | error
  const [error, setError] = React.useState(null)
  const [importedMaterial, setImportedMaterial] = React.useState(null)

  React.useEffect(() => {
    if (!open) return
    setUrl('')
    setStatus('idle')
    setError(null)
    setImportedMaterial(null)
  }, [open])

  async function handleImport() {
    const trimmed = url.trim()
    if (!trimmed) {
      setError('Paste a YouTube video URL to continue.')
      return
    }
    if (!looksLikeYoutubeUrl(trimmed)) {
      setError('That doesn\u2019t look like a YouTube URL.')
      return
    }

    setStatus('importing')
    setError(null)
    try {
      const { material } = await importYoutubeMaterial(subjectId, trimmed)
      setStatus('success')
      setImportedMaterial(material)
      onImported?.(material)
    } catch (err) {
      setStatus('error')
      // err.message already carries the backend's safe, specific message
      // (invalid URL, unsupported domain, video unavailable, no
      // transcript, upstream failure, duplicate import, etc.) — see
      // materials-controller.js's importYoutube. Sprint 8-22: when the
      // backend marks the failure `retryable` (a timeout or transient
      // upstream issue, not a genuine "this video has no transcript"),
      // say so explicitly so the student knows trying again is worth it.
      const message = err.message || 'Could not import this video. Please try again.'
      setError(err.retryable ? `${message} This is usually temporary — try again in a moment.` : message)
    }
  }

  const importing = status === 'importing'

  return (
    <Dialog
      open={open}
      onClose={importing ? undefined : onClose}
      title="Add a YouTube video"
      description="Paste a link — we'll pull in the transcript as a study material."
    >
      {status === 'success' ? (
        <div className="flex flex-col items-center py-4 text-center">
          <CheckCircle2 className="h-10 w-10 text-teal-500" strokeWidth={1.75} />
          <p className="mt-3 text-sm font-medium">{importedMaterial?.original_filename || 'Video'} added</p>
          <p className="mt-1 text-xs text-ink-soft dark:text-fog">
            The transcript is being processed into this subject.
          </p>
          <Button variant="outline" size="sm" className="mt-5" onClick={onClose}>
            Done
          </Button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-lg border border-ink/15 px-3.5 py-2.5 dark:border-paper/20">
            <Video className="h-5 w-5 shrink-0 text-error" strokeWidth={1.75} />
            <Input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              disabled={importing}
              className="h-auto border-0 px-0 focus-visible:ring-0"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !importing) handleImport()
              }}
            />
          </div>

          {error && (
            <p className="mt-4 rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
              {error}
            </p>
          )}

          <p className="mt-3 text-xs text-ink-soft dark:text-fog">
            Only videos with captions/transcripts available can be imported.
          </p>

          <div className="mt-5 flex justify-end gap-3">
            <Button variant="ghost" onClick={onClose} disabled={importing}>
              Cancel
            </Button>
            <Button variant="highlight" onClick={handleImport} disabled={!url.trim() || importing}>
              {importing ? 'Importing…' : 'Add video'}
            </Button>
          </div>
        </>
      )}
    </Dialog>
  )
}
