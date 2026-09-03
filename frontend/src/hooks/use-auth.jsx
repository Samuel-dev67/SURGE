import * as React from 'react'
import { supabase } from '@/lib/supabase'

const AuthContext = React.createContext(undefined)

/**
 * Deliberately minimal: this context only tracks session/user/loading.
 * Actual actions (signIn, signUp, signOut, password reset) live in
 * features/auth/auth-actions.js and are called directly by forms —
 * keeping this context from becoming a dumping ground for unrelated logic.
 *
 * Auto-login: supabase-js persists the session itself (Sprint 1 client
 * defaults), so getSession() on mount rehydrates it without any extra code.
 * Auto-logout: onAuthStateChange fires with a null session if a token
 * refresh fails (e.g. revoked/expired), which flows straight into state here.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = React.useState(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  const value = React.useMemo(
    () => ({
      user: session?.user ?? null,
      session,
      loading,
    }),
    [session, loading]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = React.useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
