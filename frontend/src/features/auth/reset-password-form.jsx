import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from './components/form-field'
import { AuthShell } from './components/auth-shell'
import { getPasswordError, getConfirmPasswordError } from '@/lib/validators'
import { completePasswordReset } from './auth-actions'
import { useAuth } from '@/hooks/use-auth'

export function ResetPasswordForm() {
  const navigate = useNavigate()
  const { session, loading } = useAuth()
  const [form, setForm] = React.useState({ password: '', confirmPassword: '' })
  const [errors, setErrors] = React.useState({})
  const [formError, setFormError] = React.useState(null)
  const [submitting, setSubmitting] = React.useState(false)
  const [done, setDone] = React.useState(false)

  function validate() {
    const next = {}
    const passwordError = getPasswordError(form.password)
    if (passwordError) next.password = passwordError
    const confirmError = getConfirmPasswordError(form.password, form.confirmPassword)
    if (confirmError) next.confirmPassword = confirmError
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setFormError(null)
    if (!validate()) return

    setSubmitting(true)
    try {
      await completePasswordReset(form.password)
      setDone(true)
      setTimeout(() => navigate('/login', { replace: true }), 1800)
    } catch (err) {
      setFormError(err.message || 'Something went wrong. Please request a new reset link.')
    } finally {
      setSubmitting(false)
    }
  }

  // No recovery session present — the link was invalid, already used, or expired.
  if (!loading && !session) {
    return (
      <AuthShell title="Reset link expired" subtitle="This password reset link is invalid or has expired.">
        <p className="text-sm text-ink-soft dark:text-fog">Request a new one from the login page.</p>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Set a new password" subtitle="Choose something you'll remember this time.">
      {done ? (
        <p className="rounded-lg bg-highlighter/20 px-3 py-2 text-sm text-ink dark:text-paper">
          Password updated. Redirecting you to log in…
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FormField label="New password" error={errors.password}>
            <Input
              type="password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              autoComplete="new-password"
            />
          </FormField>
          <FormField label="Confirm new password" error={errors.confirmPassword}>
            <Input
              type="password"
              value={form.confirmPassword}
              onChange={(e) => setForm((f) => ({ ...f, confirmPassword: e.target.value }))}
              autoComplete="new-password"
            />
          </FormField>

          {formError && (
            <p className="rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
              {formError}
            </p>
          )}

          <Button type="submit" variant="highlight" className="w-full" disabled={submitting}>
            {submitting ? 'Updating…' : 'Update password'}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
