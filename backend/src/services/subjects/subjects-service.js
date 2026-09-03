import { supabaseAdmin } from '../../db/supabase-client.js'

/**
 * supabaseAdmin uses the service role key, which bypasses RLS entirely.
 * That means ownership scoping (`.eq('user_id', userId)`) in every query
 * below is load-bearing, not redundant — RLS in the migration is the
 * database-level backstop for direct/future access paths, but this
 * service is what actually enforces "users only see their own subjects"
 * for requests that go through the backend.
 */

export async function listSubjects(userId) {
  const { data, error } = await supabaseAdmin
    .from('subjects')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data
}

export async function getSubject(userId, id) {
  const { data, error } = await supabaseAdmin
    .from('subjects')
    .select('*')
    .eq('user_id', userId)
    .eq('id', id)
    .maybeSingle()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  if (!data) throw Object.assign(new Error('Subject not found.'), { status: 404 })
  return data
}

export async function createSubject(userId, { name, description, color, icon }) {
  const { data, error } = await supabaseAdmin
    .from('subjects')
    .insert({
      user_id: userId,
      name: name.trim(),
      description: description?.trim() || null,
      color: color || null,
      icon: icon || null,
    })
    .select()
    .single()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data
}

export async function updateSubject(userId, id, updates) {
  // Confirms ownership and gives a clean 404 before attempting the update.
  await getSubject(userId, id)

  const patch = {}
  if (updates.name !== undefined) patch.name = updates.name.trim()
  if (updates.description !== undefined) patch.description = updates.description?.trim() || null
  if (updates.color !== undefined) patch.color = updates.color || null
  if (updates.icon !== undefined) patch.icon = updates.icon || null

  const { data, error } = await supabaseAdmin
    .from('subjects')
    .update(patch)
    .eq('user_id', userId)
    .eq('id', id)
    .select()
    .single()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data
}

export async function deleteSubject(userId, id) {
  await getSubject(userId, id)

  const { error } = await supabaseAdmin.from('subjects').delete().eq('user_id', userId).eq('id', id)

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
}
