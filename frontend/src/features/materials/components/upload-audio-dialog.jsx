import * as React from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { UploadDropzone } from './upload-dropzone'
import { UploadProgress } from './upload-progress'
import { ACCEPTED_AUDIO_MIME_TYPES, ACCEPTED_AUDIO_EXTENSIONS } from '../material-options'
import { uploadAudioMaterial } from '../materials-api'

/**
 * Sprint 8-19: Audio + Transcription. Mirrors UploadDialog's idle/
 * uploading/success/error state machine exactly (same convention
 * AddYoutubeDialog followed for a different input type in Sprint 8-18)
 * — reuses the same UploadDropzone/UploadProgress components with an
 * audio-specific accept filter, rather than building parallel ones.
 * "Uploading" here covers both the actual file transfer AND the
 * server-side transcription that runs automatically once the upload
 * completes (see materials-controller.js's uploadAudio) — from this
 * dialog's point of view it's one continuous wait, same as how
 * UploadDialog's "Uploading…" already covers the automatic
 * processDocument() call for a regular file.
 */
export function UploadAudioDialog({ open, onClose, subjectId, onUploaded }) {
  const [file, setFile] = React.useState(null)
  const [progress, setProgress] = React.useState(0)
  const [status, setStatus] = React.useState('idle') // idle | uploading | transcribing | success | error
  const [error, setError] = React.useState(null)

  React.useEffect(() => {
    if (!open) return
    setFile(null)
    setProgress(0)
    setStatus('idle')
    setError(null)
  }, [open])

  function handleFileSelected(candidate) {
    if (!ACCEPTED_AUDIO_MIME_TYPES.includes(candidate.type)) {
      setError('Unsupported audio format. Allowed: MP3, WAV.')
      setFile(null)
      return
    }
    setError(null)
    setFile(candidate)
  }

  async function handleUpload() {
    if (!file) return
    setStatus('uploading')
    setError(null)
    setProgress(0)
    try {
      const { material } = await uploadAudioMaterial(subjectId, file, (pct) => {
        setProgress(pct)
        // The upload transfer itself finishes well before the response
        // comes back — the request stays open while the backend
        // transcribes (see the dialog-level comment above). Once the
        // transfer hits 100%, the wait that follows is transcription,
        // not upload, so the label should say so.
        if (pct >= 100) setStatus('transcribing')
      })
      setStatus('success')
      onUploaded?.(material)
    } catch (err) {
      setStatus('error')
      // err.message already carries the backend's safe, specific message
      // (unsupported format, too large, transcription failure, etc.) —
      // see materials-controller.js's uploadAudio /
      // transcription-service.js's typed errors.
      setError(err.message || 'Could not add this audio. Please try again.')
    }
  }

  const busy = status === 'uploading' || status === 'transcribing'

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onClose}
      title="Add a lecture recording"
      description="MP3 or WAV — up to 80MB. We'll transcribe it into a study material."
    >
      {status === 'success' ? (
        <div className="flex flex-col items-center py-4 text-center">
          <CheckCircle2 className="h-10 w-10 text-teal-500" strokeWidth={1.75} />
          <p className="mt-3 text-sm font-medium">{file?.name} added</p>
          <p className="mt-1 text-xs text-ink-soft dark:text-fog">
            The transcript has been processed into this subject.
          </p>
          <Button variant="outline" size="sm" className="mt-5" onClick={onClose}>
            Done
          </Button>
        </div>
      ) : (
        <>
          <UploadDropzone
            file={file}
            onFileSelected={handleFileSelected}
            disabled={busy}
            hasError={Boolean(error)}
            accept={ACCEPTED_AUDIO_EXTENSIONS}
            helpText="or click to browse — MP3, WAV"
          />

          {status === 'uploading' && (
            <div className="mt-4">
              <UploadProgress progress={progress} />
            </div>
          )}

          {status === 'transcribing' && (
            <p className="mt-4 rounded-lg bg-ink/5 px-3 py-2 text-sm text-ink-soft dark:bg-paper/10 dark:text-fog">
              Transcribing your recording — this can take a little while for longer audio…
            </p>
          )}

          {error && (
            <p className="mt-4 rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
              {error}
            </p>
          )}

          <div className="mt-5 flex justify-end gap-3">
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button variant="highlight" onClick={handleUpload} disabled={!file || busy}>
              {status === 'uploading' ? 'Uploading…' : status === 'transcribing' ? 'Transcribing…' : 'Add recording'}
            </Button>
          </div>
        </>
      )}
    </Dialog>
  )
}
