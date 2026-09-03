import * as React from 'react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

export function DeleteSubjectDialog({ open, onClose, onConfirm, subjectName }) {
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState(null)

  async function handleConfirm() {
    setSubmitting(true)
    setError(null)
    try {
      await onConfirm()
      onClose()
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Delete subject?">
      <p className="text-sm text-ink-soft dark:text-fog">
        This will permanently delete{' '}
        <span className="font-medium text-ink dark:text-paper">{subjectName}</span>. This can't be
        undone.
      </p>

      {error && (
        <p className="mt-3 rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
          {error}
        </p>
      )}

      <div className="mt-5 flex justify-end gap-3">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="destructive"
          onClick={handleConfirm}
          disabled={submitting}
        >
          {submitting ? 'Deleting…' : 'Delete'}
        </Button>
      </div>
    </Dialog>
  )
}
