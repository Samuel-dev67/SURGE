import * as React from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { UploadDropzone } from './upload-dropzone'
import { UploadProgress } from './upload-progress'
import { ACCEPTED_MIME_TYPES } from '../material-options'
import { uploadMaterial } from '../materials-api'

export function UploadDialog({ open, onClose, subjectId, onUploaded }) {
  const [file, setFile] = React.useState(null)
  const [progress, setProgress] = React.useState(0)
  const [status, setStatus] = React.useState('idle') // idle | uploading | success | error
  const [error, setError] = React.useState(null)

  React.useEffect(() => {
    if (!open) return
    setFile(null)
    setProgress(0)
    setStatus('idle')
    setError(null)
  }, [open])

  function handleFileSelected(candidate) {
    if (!ACCEPTED_MIME_TYPES.includes(candidate.type)) {
      setError('Unsupported file type. Allowed: PDF, DOCX, PPTX, TXT.')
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
      const { material } = await uploadMaterial(subjectId, file, setProgress)
      setStatus('success')
      onUploaded?.(material)
    } catch (err) {
      setStatus('error')
      setError(err.message || 'Upload failed. Please try again.')
    }
  }

  const uploading = status === 'uploading'

  return (
    <Dialog
      open={open}
      onClose={uploading ? undefined : onClose}
      title="Upload study material"
      description="PDF, DOCX, PPTX, or TXT — up to 20MB."
    >
      {status === 'success' ? (
        <div className="flex flex-col items-center py-4 text-center">
          <CheckCircle2 className="h-10 w-10 text-teal-500" strokeWidth={1.75} />
          <p className="mt-3 text-sm font-medium">{file?.name} uploaded</p>
          <p className="mt-1 text-xs text-ink-soft dark:text-fog">Your file has been added to this subject.</p>
          <Button variant="outline" size="sm" className="mt-5" onClick={onClose}>
            Done
          </Button>
        </div>
      ) : (
        <>
          <UploadDropzone
            file={file}
            onFileSelected={handleFileSelected}
            disabled={uploading}
            hasError={Boolean(error)}
          />

          {uploading && (
            <div className="mt-4">
              <UploadProgress progress={progress} />
            </div>
          )}

          {error && (
            <p className="mt-4 rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
              {error}
            </p>
          )}

          <div className="mt-5 flex justify-end gap-3">
            <Button variant="ghost" onClick={onClose} disabled={uploading}>
              Cancel
            </Button>
            <Button variant="highlight" onClick={handleUpload} disabled={!file || uploading}>
              {uploading ? 'Uploading…' : 'Upload'}
            </Button>
          </div>
        </>
      )}
    </Dialog>
  )
}
