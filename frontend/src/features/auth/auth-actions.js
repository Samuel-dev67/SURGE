import { apiFetch } from '@/lib/api'
import { supabase } from '@/lib/supabase'

/**
 * After a backend register/login call succeeds, the *frontend* Supabase
 * client still needs the resulting session — everything else in the app
 * (apiFetch, useAuth) reads sessions from that client, not from these
 * function return values.
 */
async function hydrateSession(session) {
  if (!session) return
  await supabase.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  })
}

export async function registerAccount({ email, password, displayName }) {
  const data = await apiFetch('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, displayName }),
  })
  await hydrateSession(data.session)
  return data
}

export async function loginAccount({ email, password }) {
  const data = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
  await hydrateSession(data.session)
  return data
}

export async function logoutAccount() {
  // Clearing the local session is what actually logs the user out of
  // this app. The backend call best-effort revokes the session
  // server-side too, but isn't awaited critically — a failure there
  // shouldn't block the user from leaving.
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token

  await supabase.auth.signOut()

  if (token) {
    apiFetch('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {})
  }
}

export async function requestPasswordReset(email) {
  return apiFetch('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

/**
 * Completes a password reset. Called from the Reset Password page after
 * Supabase has already established a temporary recovery session from the
 * link in the user's email (handled automatically by supabase-js reading
 * the URL fragment) — this goes straight to the Supabase client, not the
 * backend. See Sprint 2 architecture notes.
 */
export async function completePasswordReset(newPassword) {
  const { error } = await supabase.auth.updateUser({ password: newPassword })
  if (error) throw new Error(error.message)
}
