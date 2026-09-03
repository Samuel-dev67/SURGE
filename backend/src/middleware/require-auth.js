import { supabaseAdmin } from '../db/supabase-client.js'

/**
 * Validates the Supabase JWT on protected routes. This is the app-layer
 * check; RLS policies on the database are the second, independent line
 * of defense — this middleware should never be treated as sufficient
 * on its own for authorization decisions beyond "is this a valid user."
 */
export async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization

  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Missing or malformed Authorization header' })
  }

  const token = authHeader.slice('Bearer '.length)

  const { data, error } = await supabaseAdmin.auth.getUser(token)

  if (error || !data?.user) {
    return res.status(401).json({ message: 'Invalid or expired session' })
  }

  req.user = data.user
  next()
}
