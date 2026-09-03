import { supabaseAdmin } from '../../db/supabase-client.js'

/**
 * Sprint 8-1: Unified Search. Plain database search (ilike) across the
 * three domains the Project Bible calls out — subjects, materials, and
 * chats. Deliberately NOT semantic/vector search; that's the separate
 * RAG retrieval pipeline in ../retrieval/retrieval-service.js and is out
 * of scope here.
 *
 * Every query below filters by user_id (or, for chat_messages, by the
 * owning conversation's user_id) the same way subjects-service.js and
 * materials-service.js already do — supabaseAdmin uses the service role
 * key and bypasses RLS, so this scoping is load-bearing, not redundant.
 */

// Per-category cap. Small and fixed rather than a client-supplied limit —
// this is a "find and navigate" search, not a paginated browse, so a
// generous-but-bounded number of best matches per category is enough.
const RESULTS_PER_CATEGORY = 5

/**
 * ilike patterns treat `%` and `_` as wildcards. Escaping them keeps a
 * search for a literal "%" or "_" in a filename/title from behaving like
 * a wildcard match instead of a literal one.
 */
function escapeIlike(value) {
  return value.replace(/[%_]/g, (ch) => `\\${ch}`)
}

function toContainsPattern(query) {
  return `%${escapeIlike(query)}%`
}

async function searchSubjects(userId, pattern) {
  const { data, error } = await supabaseAdmin
    .from('subjects')
    .select('id, name, color, icon, updated_at')
    .eq('user_id', userId)
    .ilike('name', pattern)
    .order('updated_at', { ascending: false })
    .limit(RESULTS_PER_CATEGORY)

  if (error) throw Object.assign(new Error(error.message), { status: 500 })

  return (data || []).map((s) => ({
    id: s.id,
    name: s.name,
    color: s.color,
    icon: s.icon,
  }))
}

async function searchMaterials(userId, pattern) {
  const { data, error } = await supabaseAdmin
    .from('study_materials')
    .select('id, original_filename, subject_id, updated_at')
    .eq('user_id', userId)
    .ilike('original_filename', pattern)
    .order('updated_at', { ascending: false })
    .limit(RESULTS_PER_CATEGORY)

  if (error) throw Object.assign(new Error(error.message), { status: 500 })

  const materials = data || []
  const subjectNameById = await getSubjectNamesById(
    userId,
    materials.map((m) => m.subject_id)
  )

  return materials.map((m) => ({
    id: m.id,
    name: m.original_filename,
    subjectId: m.subject_id,
    subjectName: subjectNameById.get(m.subject_id) || null,
  }))
}

/**
 * Chats match on two independent things — conversation title and message
 * content — so this runs both lookups and merges them into one
 * deduplicated, per-conversation result list. Each is capped
 * independently before merging so a very chatty match on content can't
 * crowd out every title match (or vice versa).
 */
async function searchChats(userId, pattern) {
  const [byTitle, byContent] = await Promise.all([
    searchChatsByTitle(userId, pattern),
    searchChatsByContent(userId, pattern),
  ])

  const merged = new Map()
  for (const conv of [...byTitle, ...byContent]) {
    if (!merged.has(conv.id)) merged.set(conv.id, conv)
  }

  const results = [...merged.values()].slice(0, RESULTS_PER_CATEGORY)

  const subjectNameById = await getSubjectNamesById(
    userId,
    results.map((c) => c.subjectId)
  )

  return results.map((c) => ({
    id: c.id,
    title: c.title,
    subjectId: c.subjectId,
    subjectName: subjectNameById.get(c.subjectId) || null,
    matchedIn: c.matchedIn,
  }))
}

async function searchChatsByTitle(userId, pattern) {
  const { data, error } = await supabaseAdmin
    .from('chat_conversations')
    .select('id, title, subject_id, updated_at')
    .eq('user_id', userId)
    .ilike('title', pattern)
    .order('updated_at', { ascending: false })
    .limit(RESULTS_PER_CATEGORY)

  if (error) throw Object.assign(new Error(error.message), { status: 500 })

  return (data || []).map((c) => ({
    id: c.id,
    title: c.title,
    subjectId: c.subject_id,
    matchedIn: 'title',
  }))
}

/**
 * chat_messages has no user_id column of its own (see migration 0004) —
 * ownership is enforced by joining to the owning chat_conversations row,
 * exactly as the RLS policies on that table already do. `!inner` makes
 * this an inner join so the `chat_conversations.user_id` filter actually
 * restricts which messages are visible, rather than just affecting which
 * embedded conversation object comes back.
 */
async function searchChatsByContent(userId, pattern) {
  const { data, error } = await supabaseAdmin
    .from('chat_messages')
    .select('conversation_id, created_at, chat_conversations!inner(id, title, subject_id, user_id)')
    .eq('chat_conversations.user_id', userId)
    .ilike('content', pattern)
    .order('created_at', { ascending: false })
    .limit(RESULTS_PER_CATEGORY)

  if (error) throw Object.assign(new Error(error.message), { status: 500 })

  return (data || [])
    .filter((row) => row.chat_conversations)
    .map((row) => ({
      id: row.chat_conversations.id,
      title: row.chat_conversations.title,
      subjectId: row.chat_conversations.subject_id,
      matchedIn: 'content',
    }))
}

/**
 * Small batch lookup, same shape/reasoning as materials-service.js's
 * getMaterialsByIds — scoped by user_id so a citation-like result can
 * never surface another user's subject name, missing ids degrade to
 * `null` rather than throwing.
 */
async function getSubjectNamesById(userId, ids) {
  const uniqueIds = [...new Set(ids)].filter(Boolean)
  if (uniqueIds.length === 0) return new Map()

  const { data, error } = await supabaseAdmin
    .from('subjects')
    .select('id, name')
    .eq('user_id', userId)
    .in('id', uniqueIds)

  if (error) throw Object.assign(new Error(error.message), { status: 500 })

  return new Map((data || []).map((s) => [s.id, s.name]))
}

/**
 * @param {string} userId
 * @param {string} rawQuery
 * @returns {Promise<{ subjects: Array, materials: Array, chats: Array }>}
 *   Empty arrays (not an error) for a blank/whitespace-only query — the
 *   caller doesn't need a special case for "nothing typed yet".
 */
export async function searchAll(userId, rawQuery) {
  const query = typeof rawQuery === 'string' ? rawQuery.trim() : ''
  if (!query) return { subjects: [], materials: [], chats: [] }

  const pattern = toContainsPattern(query)

  const [subjects, materials, chats] = await Promise.all([
    searchSubjects(userId, pattern),
    searchMaterials(userId, pattern),
    searchChats(userId, pattern),
  ])

  return { subjects, materials, chats }
}
