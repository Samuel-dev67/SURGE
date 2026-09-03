import * as React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from './components/form-field'
import { AuthShell } from './components/auth-shell'
import { isValidEmail, getPasswordError, getConfirmPasswordError } from '@/lib/validators'
import { registerAccount } from './auth-actions'

export function RegisterForm() {
  const navigate = useNavigate()
  const [form, setForm] = React.useState({
    displayName: '',
    email: '',
    password: '',
    confirmPassword: '',
  })
  const [errors, setErrors] = React.useState({})
  const [formError, setFormError] = React.useState(null)
  const [notice, setNotice] = React.useState(null)
  const [submitting, setSubmitting] = React.useState(false)

  function validate() {
    const next = {}
    if (!isValidEmail(form.email)) next.email = 'Enter a valid email address.'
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
    setNotice(null)
    if (!validate()) return

    setSubmitting(true)
    try {
      const data = await registerAccount(form)
      if (data.session) {
        navigate('/dashboard', { replace: true })
      } else {
        setNotice(data.message || 'Check your email to confirm your account.')
      }
    } catch (err) {
      setFormError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Start studying smarter in a few seconds."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="text-indigo hover:underline">
            Log in
          </Link>
        </>
      }
    >
      {notice ? (
        <p className="rounded-lg bg-highlighter/20 px-3 py-2 text-sm text-ink dark:text-paper">
          {notice}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FormField label="Display name" error={errors.displayName}>
            <Input
              value={form.displayName}
              onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
              autoComplete="name"
              placeholder="Optional"
            />
          </FormField>
          <FormField label="Email" error={errors.email}>
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              autoComplete="email"
            />
          </FormField>
          <FormField label="Password" error={errors.password}>
            <Input
              type="password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              autoComplete="new-password"
            />
          </FormField>
          <FormField label="Confirm password" error={errors.confirmPassword}>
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
            {submitting ? 'Creating account…' : 'Create account'}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
