import { supabaseAdmin } from '../../db/supabase-client.js'
import { getSubject } from '../subjects/subjects-service.js'
import { buildSystemPrompt, buildHistory } from './prompt-builder.js'
import { generateReplyStream } from './gemini-service.js'
import { searchRelevantChunks } from '../retrieval/retrieval-service.js'
import { getMaterialsByIds, getMaterial } from '../materials/materials-service.js'

export async function listConversations(userId, subjectId) {
  let query = supabaseAdmin.from('chat_conversations').select('*').eq('user_id', userId)
  if (subjectId) query = query.eq('subject_id', subjectId)

  const { data, error } = await query.order('updated_at', { ascending: false })
  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data
}

export async function getConversation(userId, id) {
  const { data: conversation, error } = await supabaseAdmin
    .from('chat_conversations')
    .select('*')
    .eq('user_id', userId)
    .eq('id', id)
    .maybeSingle()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  if (!conversation) throw Object.assign(new Error('Conversation not found.'), { status: 404 })

  const { data: messages, error: messagesError } = await supabaseAdmin
    .from('chat_messages')
    .select('*')
    .eq('conversation_id', id)
    .order('created_at', { ascending: true })

  if (messagesError) throw Object.assign(new Error(messagesError.message), { status: 500 })

  return { ...conversation, messages }
}

export async function createConversation(userId, subjectId, title) {
  // Confirms the subject exists AND belongs to this user first.
  await getSubject(userId, subjectId)

  const { data, error } = await supabaseAdmin
    .from('chat_conversations')
    .insert({ user_id: userId, subject_id: subjectId, title: title?.trim() || 'New conversation' })
    .select()
    .single()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data
}

export async function deleteConversation(userId, id) {
  // Ownership check first, for a clean 404 rather than a silent no-op delete.
  await getConversation(userId, id)

  const { error } = await supabaseAdmin
    .from('chat_conversations')
    .delete()
    .eq('user_id', userId)
    .eq('id', id)

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
}

// citations (Sprint 7D-2): null for user messages (only assistant replies
// cite study material) and for assistant replies that cited nothing —
// both read as "no citations" by the frontend, so no distinction is made
// between them here.
async function saveMessage(conversationId, role, content, citations = null) {
  const { data, error } = await supabaseAdmin
    .from('chat_messages')
    .insert({ conversation_id: conversationId, role, content, citations })
    .select()
    .single()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data
}

function deriveTitle(firstMessage) {
  const trimmed = firstMessage.trim()
  return trimmed.length > 60 ? `${trimmed.slice(0, 60)}…` : trimmed
}

/**
 * Orchestrates one chat turn: verify ownership, load context (subject +
 * history), build the prompt, stream from Gemini, persist both the user's
 * message and the assistant's full reply once streaming completes.
 *
 * @param {object} params
 * @param {string} params.userId
 * @param {string} params.conversationId
 * @param {string} params.userMessage
 * @param {string} params.mode - one of prompt-builder's EXPLANATION_MODES
 * @param {string} [params.materialId] - Sprint 8-23: Document Workspace.
 *   When present, scopes retrieval to exactly this one material instead
 *   of the whole subject (still the same searchRelevantChunks/RAG
 *   pipeline — just one more filter, see retrieval-service.js). Ownership
 *   is verified here via getMaterial(userId, materialId) BEFORE it is
 *   ever passed to retrieval — an invalid/foreign materialId throws the
 *   same 404 getMaterial always throws, failing the whole chat turn
 *   rather than silently falling back to unscoped retrieval.
 * @param {string} [params.selectedText] - Sprint 8-23: Document Workspace.
 *   Text the student highlighted in the active material's viewer,
 *   included as additional (not primary) context — see prompt-builder.js's
 *   buildSelectionBlock. Never itself treated as a citable source.
 * @param {(chunk: string) => void} params.onChunk - called as text streams in
 * @returns {Promise<{ userMessage: object, assistantMessage: object, conversation: object, citations: Array<{ excerptNumber: number, materialId: string, materialName: string|null, subjectId: string, chunkIndex: number, similarity: number }> }>}
 *   `citations` describes the study-material excerpts actually included
 *   in this turn's prompt, in retrieval order, with no embedding/vector
 *   data — empty when nothing was retrieved or nothing was relevant
 *   enough to fit the context budget. As of Sprint 7D-2 this same array
 *   (or null) is also persisted on `assistantMessage.citations`, so it
 *   survives a reload — see migration 0009 and getConversation() above,
 *   which returns it via a plain `select('*')` with no extra code needed.
 */
export async function sendMessage({ userId, conversationId, userMessage, mode, materialId, selectedText, onChunk }) {
  const conversation = await getConversation(userId, conversationId)
  const subject = await getSubject(userId, conversation.subject_id)

  // Sprint 8-23: Document Workspace. Verified BEFORE saving the user's
  // message or attempting retrieval, so an invalid/foreign materialId
  // fails the whole turn cleanly (404) rather than silently degrading to
  // subject-wide retrieval — a student who selected a material expects
  // answers scoped to it, not a quiet fallback.
  if (materialId) {
    await getMaterial(userId, materialId)
  }

  const savedUserMessage = await saveMessage(conversationId, 'user', userMessage)

  // Retrieval (Sprint 7C-2; material-scoped as of Sprint 8-23). Isolated
  // in its own try/catch — a retrieval failure must never break the chat
  // turn. The user still gets a normal (ungrounded) answer rather than
  // an error.
  let retrievedChunks = []
  try {
    retrievedChunks = await searchRelevantChunks({
      userId,
      subjectId: conversation.subject_id,
      materialId: materialId || undefined,
      query: userMessage,
      // No limit/minSimilarity override — uses retrieval-service.js's
      // centrally-defined DEFAULT_RETRIEVAL_LIMIT and
      // MIN_SIMILARITY_THRESHOLD (Sprint 7D-3) rather than a hardcoded
      // number here.
    })
  } catch (err) {
    console.error('[conversation-service] retrieval failed, continuing without study material context:', err.message)
    retrievedChunks = []
  }

  const { systemPrompt, citations } = buildSystemPrompt({
    subjectName: subject.name,
    mode,
    retrievedChunks,
    selectedText,
  })
  const history = buildHistory(conversation.messages)

  let fullReply = ''
  for await (const chunk of generateReplyStream({ systemPrompt, history, userMessage })) {
    fullReply += chunk
    onChunk?.(chunk)
  }

  // Citations (Sprint 7C-4, persisted as of 7D-2). Attach the
  // study-material sources actually used to build this turn's prompt,
  // enriched with a display filename. Isolated in its own try/catch for
  // the same reason as retrieval above — a lookup failure here must
  // never invalidate an otherwise-successful reply. Worst case, citations
  // come back without filenames rather than the chat turn failing after
  // the model has already answered.
  //
  // Computed before saveMessage() below so the assistant row is written
  // once, with content and citations together, rather than saving then
  // updating.
  let sourcedCitations = []
  if (citations.length > 0) {
    try {
      const materials = await getMaterialsByIds(userId, citations.map((c) => c.materialId))
      sourcedCitations = citations.map((c) => ({
        ...c,
        materialName: materials.get(c.materialId)?.original_filename || null,
      }))
    } catch (err) {
      console.error('[conversation-service] citation lookup failed, returning citations without filenames:', err.message)
      sourcedCitations = citations.map((c) => ({ ...c, materialName: null }))
    }
  }

  // citations column added in migration 0009 — null (not []) when there's
  // nothing to store, matching how pre-7D-2 rows and userless-context
  // turns both read as "no citations" on the frontend.
  const savedAssistantMessage = await saveMessage(
    conversationId,
    'assistant',
    fullReply,
    sourcedCitations.length > 0 ? sourcedCitations : null
  )

  // Auto-title the conversation from the first exchange, if it's still
  // sitting at the default.
  let updatedConversation = conversation
  if (conversation.title === 'New conversation' && conversation.messages.length === 0) {
    // Sprint 8-8 hardening: adds the same explicit user_id scoping every
    // other write in this file already has. Functionally redundant here
    // — `conversationId` was already ownership-verified by getConversation()
    // above and is never reassigned — but keeping every supabaseAdmin
    // write in this file scoped the same way means a future edit can't
    // accidentally introduce an unscoped one by copying this line as a
    // template.
    const { data, error } = await supabaseAdmin
      .from('chat_conversations')
      .update({ title: deriveTitle(userMessage) })
      .eq('user_id', userId)
      .eq('id', conversationId)
      .select()
      .single()
    if (!error) updatedConversation = data
  }

  return {
    userMessage: savedUserMessage,
    assistantMessage: savedAssistantMessage,
    conversation: updatedConversation,
    citations: sourcedCitations,
  }
}
