import * as React from 'react'
import { UploadCloud } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getMaterialIcon, formatFileSize, ACCEPTED_EXTENSIONS } from '../material-options'
import { FileTypeBadge } from './file-type-badge'

/**
 * `accept`/`helpText` are optional overrides (Sprint 8-19) so this same
 * dropzone can be reused for the audio upload dialog instead of
 * building a second one — default values exactly match every existing
 * caller's prior behavior (document upload), so nothing changes for
 * them.
 */
export function UploadDropzone({
  file,
  onFileSelected,
  disabled,
  hasError,
  accept = ACCEPTED_EXTENSIONS,
  helpText = 'or click to browse — PDF, DOCX, PPTX, TXT',
}) {
  const [dragActive, setDragActive] = React.useState(false)
  const inputRef = React.useRef(null)

  function handleFiles(fileList) {
    const candidate = fileList?.[0]
    if (candidate) onFileSelected(candidate)
  }

  function handleDrop(e) {
    e.preventDefault()
    setDragActive(false)
    if (disabled) return
    handleFiles(e.dataTransfer.files)
  }

  const SelectedIcon = file ? getMaterialIcon(file.type) : null

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        if (!disabled) setDragActive(true)
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={handleDrop}
      onClick={() => !disabled && inputRef.current?.click()}
      role="button"
      tabIndex={0}
      aria-label="Upload file"
      className={cn(
        'flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors',
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        dragActive
          ? 'border-indigo bg-indigo/5'
          : hasError
            ? 'border-error/50 dark:border-error/50'
            : 'border-ink/15 hover:border-ink/25 dark:border-paper/20'
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        disabled={disabled}
        onChange={(e) => handleFiles(e.target.files)}
      />
      {file ? (
        <>
          {SelectedIcon && <SelectedIcon className="h-8 w-8 text-indigo" strokeWidth={1.75} />}
          <p className="mt-3 max-w-full truncate text-sm font-medium">{file.name}</p>
          <div className="mt-2 flex items-center gap-2">
            <FileTypeBadge mimeType={file.type} />
            <span className="font-mono text-xs text-ink-soft dark:text-fog">{formatFileSize(file.size)}</span>
          </div>
        </>
      ) : (
        <>
          <UploadCloud className="h-8 w-8 text-ink-soft dark:text-fog" strokeWidth={1.75} />
          <p className="mt-3 text-sm font-medium">Drag and drop a file here</p>
          <p className="mt-1 text-xs text-ink-soft dark:text-fog">{helpText}</p>
        </>
      )}
    </div>
  )
}
