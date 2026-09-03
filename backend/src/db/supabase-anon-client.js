import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY

if (!supabaseAnonKey) {
  console.warn(
    '[supabase] Missing SUPABASE_ANON_KEY — copy .env.example to .env and fill in your project values.'
  )
}

/**
 * Anon-key client used ONLY by the auth proxy endpoints (register, login,
 * forgot-password). Using the anon key here — not the service role key —
 * means Supabase's own Auth validation (email format, password policy,
 * per-IP throttling) runs exactly as it would for a direct client call.
 * We are not re-implementing that validation in Express; we're proxying it.
 */
export const supabaseAnon = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key'
)
