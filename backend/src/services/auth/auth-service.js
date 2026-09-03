import { supabaseAnon } from '../../db/supabase-anon-client.js'
import { supabaseAdmin } from '../../db/supabase-client.js'

/**
 * Every function here wraps the Supabase call in its own try/catch so a
 * network-level failure (e.g. Supabase unreachable, misconfigured URL)
 * and a logical auth failure (e.g. wrong password) surface as distinct,
 * appropriately-statused errors rather than an unhandled crash either way.
 */

function isNetworkFailure(error) {
  // Supabase-js returns unreachable-server failures as a normal `error`
  // object (not a thrown exception) with no HTTP status attached — a real
  // auth rejection (bad password, weak password, etc.) always has one.
  return !error.status
}

export async function registerUser({ email, password, displayName }) {
  let result
  try {
    result = await supabaseAnon.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName || null } },
    })
  } catch {
    throw Object.assign(new Error('Auth service is unreachable. Check Supabase configuration.'), {
      status: 503,
    })
  }

  const { data, error } = result
  if (error) {
    if (isNetworkFailure(error)) {
      throw Object.assign(new Error('Auth service is unreachable. Check Supabase configuration.'), {
        status: 503,
      })
    }
    throw Object.assign(new Error(error.message), { status: 400 })
  }
  return data // { user, session } — session is null if email confirmation is required
}

export async function loginUser({ email, password }) {
  let result
  try {
    result = await supabaseAnon.auth.signInWithPassword({ email, password })
  } catch {
    throw Object.assign(new Error('Auth service is unreachable. Check Supabase configuration.'), {
      status: 503,
    })
  }

  const { data, error } = result
  if (error) {
    if (isNetworkFailure(error)) {
      throw Object.assign(new Error('Auth service is unreachable. Check Supabase configuration.'), {
        status: 503,
      })
    }
    throw Object.assign(new Error('Invalid email or password.'), { status: 401 })
  }
  return data // { user, session }
}

export async function logoutUser(accessToken) {
  if (!accessToken) return
  try {
    if (typeof supabaseAdmin.auth.admin.signOut === 'function') {
      await supabaseAdmin.auth.admin.signOut(accessToken)
    }
  } catch (err) {
    // Best-effort server-side revocation. The client has already cleared
    // its own session by the time this runs, so a failure here is not
    // fatal to the user's logout — just log it.
    console.warn('[auth] server-side session revoke failed (non-fatal):', err.message)
  }
}

export async function sendPasswordResetEmail(email, redirectTo) {
  let result
  try {
    result = await supabaseAnon.auth.resetPasswordForEmail(email, { redirectTo })
  } catch {
    throw Object.assign(new Error('Auth service is unreachable. Check Supabase configuration.'), {
      status: 503,
    })
  }

  const { error } = result
  if (error) {
    if (isNetworkFailure(error)) {
      throw Object.assign(new Error('Auth service is unreachable. Check Supabase configuration.'), {
        status: 503,
      })
    }
    throw Object.assign(new Error(error.message), { status: 400 })
  }
}
