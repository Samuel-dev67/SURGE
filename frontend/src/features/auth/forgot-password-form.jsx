import * as React from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from './components/form-field'
import { AuthShell } from './components/auth-shell'
import { isValidEmail } from '@/lib/validators'
import { requestPasswordReset } from './auth-actions'

export function ForgotPasswordForm() {
  const [email, setEmail] = React.useState('')
  const [error, setError] = React.useState(null)
  const [notice, setNotice] = React.useState(null)
  const [submitting, setSubmitting] = React.useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setNotice(null)

    if (!isValidEmail(email)) {
      setError('Enter a valid email address.')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const data = await requestPasswordReset(email)
      setNotice(data.message || 'If an account exists for that email, a reset link is on its way.')
    } catch {
      // Same message on failure as success — avoids leaking which
      // addresses are registered (mirrors the backend's own behavior).
      setNotice('If an account exists for that email, a reset link is on its way.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="We'll email you a link to get back in."
      footer={
        <Link to="/login" className="text-indigo hover:underline">
          Back to log in
        </Link>
      }
    >
      {notice ? (
        <p className="rounded-lg bg-highlighter/20 px-3 py-2 text-sm text-ink dark:text-paper">
          {notice}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FormField label="Email" error={error}>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </FormField>
          <Button type="submit" variant="highlight" className="w-full" disabled={submitting}>
            {submitting ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
