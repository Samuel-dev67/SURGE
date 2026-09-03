import { supabaseAdmin } from '../../db/supabase-client.js'

/**
 * The `handle_new_user` DB trigger (see supabase/migrations/0001_profiles.sql)
 * is the primary mechanism for creating a profile row — this function's
 * insert path is a safety net only, for users created before the trigger
 * existed or a dev project where the migration hasn't been applied yet.
 * It is NOT a substitute for running that migration.
 */
export async function getOrCreateProfile(user) {
  const { data: existing, error: fetchError } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()

  if (fetchError) {
    throw Object.assign(
      new Error(`Could not read profile — has the Sprint 2 migration been run? (${fetchError.message})`),
      { status: 500 }
    )
  }
  if (existing) return existing

  const displayName = user.user_metadata?.display_name || user.email?.split('@')[0] || 'Student'

  const { data: created, error: insertError } = await supabaseAdmin
    .from('profiles')
    .insert({ id: user.id, display_name: displayName })
    .select()
    .single()

  if (insertError) {
    throw Object.assign(
      new Error(`Could not create profile — has the Sprint 2 migration been run? (${insertError.message})`),
      { status: 500 }
    )
  }
  return created
}
