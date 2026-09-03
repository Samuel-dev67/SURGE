import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

console.log('[supabase] URL loaded:', Boolean(supabaseUrl))
console.log('[supabase] SERVICE ROLE KEY loaded:', Boolean(supabaseServiceKey))

if (!supabaseUrl || !supabaseServiceKey) {
  console.warn(
    '[supabase] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY — copy .env.example to .env and fill in your project values.'
  )
}

/**
 * Server-side Supabase client using the service role key.
 *
 * Never expose this key to the frontend.
 *
 * IMPORTANT (corrected in Sprint 8-8 — this comment previously claimed
 * the opposite): the service role key BYPASSES Row Level Security
 * entirely. RLS policies on each table are still defined (see
 * supabase/migrations/) as a database-level backstop for any future or
 * direct access path that isn't this backend, but for every query made
 * through this client, RLS enforces nothing — ownership scoping
 * (`.eq('user_id', userId)` on every read/write) in each service module
 * is what actually protects one user's data from another. See
 * subjects-service.js, materials-service.js, study-activity-service.js,
 * etc. for that scoping; never assume RLS alone covers a query made with
 * this client.
 */
export const supabaseAdmin = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseServiceKey || 'placeholder-key',
  { auth: { autoRefreshToken: false, persistSession: false } }
)
