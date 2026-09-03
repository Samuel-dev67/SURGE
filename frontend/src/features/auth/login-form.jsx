import * as React from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from './components/form-field'
import { AuthShell } from './components/auth-shell'
import { isValidEmail } from '@/lib/validators'
import { loginAccount } from './auth-actions'

export function LoginForm() {
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = location.state?.from?.pathname || '/dashboard'

  const [form, setForm] = React.useState({ email: '', password: '' })
  const [errors, setErrors] = React.useState({})
  const [formError, setFormError] = React.useState(null)
  const [submitting, setSubmitting] = React.useState(false)

  function validate() {
    const next = {}
    if (!isValidEmail(form.email)) next.email = 'Enter a valid email address.'
    if (!form.password) next.password = 'Enter your password.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setFormError(null)
    if (!validate()) return

    setSubmitting(true)
    try {
      await loginAccount(form)
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setFormError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to keep studying where you left off."
      footer={
        <>
          Don't have an account?{' '}
          <Link to="/register" className="text-indigo hover:underline">
            Sign up
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
            autoComplete="current-password"
          />
        </FormField>

        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm text-indigo hover:underline">
            Forgot password?
          </Link>
        </div>

        {formError && (
          <p className="rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
            {formError}
          </p>
        )}

        <Button type="submit" variant="highlight" className="w-full" disabled={submitting}>
          {submitting ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
    </AuthShell>
  )
}
