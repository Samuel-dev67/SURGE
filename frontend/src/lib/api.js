import { supabase } from './supabase'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000'

/**
 * Thin fetch wrapper for the backend API. Attaches the Supabase session
 * token automatically so every protected route has it. Feature modules
 * (subjects, materials, chat...) will build on top of this in later sprints
 * rather than calling fetch() directly.
 */
export async function apiFetch(path, options = {}) {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })

  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    // Sprint 8-22: preserve any extra fields the backend sent alongside
    // `message` (e.g. `retryable` on YouTube import failures — see
    // materials-controller.js's importYoutube) as properties on the
    // thrown Error, purely additive — existing callers that only read
    // `.message` are unaffected.
    throw Object.assign(new Error(body.message || `Request failed with status ${response.status}`), body)
  }

  if (response.status === 204) return null

  return response.json()
}
