import * as React from 'react'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { subjectIcons, subjectColors } from '../subject-options'
import { cn } from '@/lib/utils'

export function SubjectDialog({ open, onClose, onSubmit, initialSubject }) {
  const isEdit = Boolean(initialSubject)

  const [name, setName] = React.useState('')
  const [description, setDescription] = React.useState('')
  const [color, setColor] = React.useState(subjectColors[0].value)
  const [icon, setIcon] = React.useState(subjectIcons[0].key)
  const [error, setError] = React.useState(null)
  const [submitting, setSubmitting] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setName(initialSubject?.name || '')
    setDescription(initialSubject?.description || '')
    setColor(initialSubject?.color || subjectColors[0].value)
    setIcon(initialSubject?.icon || subjectIcons[0].key)
    setError(null)
  }, [open, initialSubject])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Subject name is required.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await onSubmit({ name: name.trim(), description: description.trim() || null, color, icon })
      onClose()
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit subject' : 'Create subject'}
      description={isEdit ? 'Update the name, description, icon, or color.' : "Give it a name and make it yours."}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium">Name</label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Organic Chemistry"
            autoFocus
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Description (optional)</label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What's this subject about?"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Icon</label>
          <div className="flex flex-wrap gap-2">
            {subjectIcons.map(({ key, icon: Icon, label }) => (
              <button
                key={key}
                type="button"
                title={label}
                onClick={() => setIcon(key)}
                className={cn(
                  'flex h-9 w-9 items-center justify-center rounded-lg border transition-colors',
                  icon === key
                    ? 'border-indigo bg-indigo/10 text-indigo'
                    : 'border-ink/10 text-ink-soft hover:bg-ink/5 dark:border-paper/15 dark:text-fog dark:hover:bg-paper/10'
                )}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Color</label>
          <div className="flex flex-wrap gap-2">
            {subjectColors.map(({ key, value }) => (
              <button
                key={key}
                type="button"
                title={key}
                onClick={() => setColor(value)}
                className={cn(
                  'h-8 w-8 rounded-full border-2 transition-transform',
                  color === value ? 'scale-110 border-ink dark:border-paper' : 'border-transparent'
                )}
                style={{ backgroundColor: value }}
              />
            ))}
          </div>
        </div>

        {error && (
          <p className="rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="highlight" disabled={submitting}>
            {submitting ? 'Saving…' : isEdit ? 'Save changes' : 'Create subject'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
