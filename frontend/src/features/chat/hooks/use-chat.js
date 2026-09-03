import * as React from 'react'
import * as chatApi from '../chat-api'

/**
 * Owns everything genuinely chat-specific: the conversation list, the
 * active conversation's messages, sending/streaming/regenerating state,
 * and errors. Deliberately does NOT own subject details (subjects-api
 * is a different domain) or UI-only layout state like the mobile
 * sidebar drawer — those stay in ChatPage per "subject/session selection
 * and layout belong to the page."
 */
export function useChat(subjectId) {
  const [conversations, setConversations] = React.useState([])
  const [conversationsLoading, setConversationsLoading] = React.useState(true)
  const [conversationsError, setConversationsError] = React.useState(null)

  const [activeId, setActiveId] = React.useState(null)
  const [messages, setMessages] = React.useState([])
  const [messagesLoading, setMessagesLoading] = React.useState(false)

  const [sending, setSending] = React.useState(false)
  const [regenerating, setRegenerating] = React.useState(false)
  const [streamingText, setStreamingText] = React.useState(null)
  const [sendError, setSendError] = React.useState(null)

  const [mode, setMode] = React.useState('simple')

  // Sprint 8-23: Document Workspace. `activeMaterialId` scopes every
  // subsequent turn's retrieval to one material (see chat-api.js's
  // sendMessage / backend conversation-service.js) — set by the
  // workspace's material selector, cleared to return to normal
  // subject-wide chat (PRD §17: "Users can... return to normal
  // context"). This is UI selection state, not persisted on the
  // conversation itself, matching the PRD's "focused context" framing
  // rather than a schema change.
  const [activeMaterialId, setActiveMaterialId] = React.useState(null)

  const loadConversations = React.useCallback(() => {
    setConversationsLoading(true)
    setConversationsError(null)
    return chatApi
      .listConversations(subjectId)
      .then((data) => setConversations(data.conversations))
      .catch((err) => setConversationsError(err.message))
      .finally(() => setConversationsLoading(false))
  }, [subjectId])

  React.useEffect(() => {
    loadConversations()
  }, [loadConversations])

  function loadMessages(id) {
    if (!id) {
      setMessages([])
      return
    }
    setMessagesLoading(true)
    setSendError(null)
    chatApi
      .getConversation(id)
      .then((data) => setMessages(data.conversation.messages))
      .catch((err) => setSendError(err.message))
      .finally(() => setMessagesLoading(false))
  }

  function selectConversation(id) {
    setActiveId(id)
    setStreamingText(null)
    setSendError(null)
    loadMessages(id)
  }

  async function newConversation() {
    setSendError(null)
    try {
      const { conversation } = await chatApi.createConversation(subjectId)
      // Refresh from the server rather than just prepending locally —
      // keeps "newest first" ordering correct against the server's own
      // sort (updated_at), not an assumption about local insertion order.
      await loadConversations()
      selectConversation(conversation.id)
      return conversation
    } catch (err) {
      setSendError(err.message)
      return null
    }
  }

  async function deleteConversation(id) {
    await chatApi.deleteConversation(id)
    if (activeId === id) {
      setActiveId(null)
      setMessages([])
    }
    await loadConversations()
  }

  /**
   * Shared by both a normal send and a regenerate — the only difference
   * is which text is sent and whether the previous assistant/user pair
   * gets replaced afterward. Streaming consumption and message/
   * conversation bookkeeping live here exactly once.
   */
  async function streamAndPersist(conversationId, text, { replaceLast = false, selectedText } = {}) {
    setSendError(null)
    setSending(true)
    setStreamingText('')

    try {
      const result = await chatApi.sendMessage({
        conversationId,
        message: text,
        mode,
        materialId: activeMaterialId || undefined,
        selectedText: selectedText || undefined,
        onChunk: (chunk) => setStreamingText((prev) => (prev ?? '') + chunk),
      })

      setMessages((prev) => {
        const withoutPending = prev.filter((m) => !String(m.id).startsWith('pending-'))
        // Regenerate: the last two persisted messages are the user
        // message being resent and the assistant reply it's replacing —
        // drop both, then append the new pair. This only replaces them
        // in this session's local view; the backend has no per-message
        // delete endpoint (frozen this sprint), so the original exchange
        // still exists server-side and would resurface on reload — see
        // Remaining TODOs in the sprint report.
        const base = replaceLast ? withoutPending.slice(0, -2) : withoutPending
        // Citations come back as a sibling field on the `done` event, not
        // nested in assistantMessage (they're not persisted to the DB —
        // see conversation-service.js). Attach them here so downstream
        // components can key off a single message object.
        const assistantMessageWithCitations = { ...result.assistantMessage, citations: result.citations }
        return [...base, result.userMessage, assistantMessageWithCitations]
      })
      setStreamingText(null)

      // Reflects the auto-generated title / bumped updated_at without a
      // full reload of the list.
      setConversations((prev) =>
        prev
          .map((c) => (c.id === result.conversation.id ? result.conversation : c))
          .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
      )

      return result
    } catch (err) {
      setSendError(err.message || 'Something went wrong. Please try again.')
      setStreamingText(null)
      throw err
    } finally {
      setSending(false)
      setRegenerating(false)
    }
  }

  // Sprint 8-23: optional second arg carries one-shot selected-text
  // context from the workspace's "Ask in Chat" selection action —
  // applies to this single turn only, never persisted as ongoing state
  // (unlike activeMaterialId, which stays scoped until the student
  // switches or clears the material).
  async function sendMessage(text, { selectedText } = {}) {
    let conversationId = activeId
    if (!conversationId) {
      try {
        const { conversation } = await chatApi.createConversation(subjectId)
        conversationId = conversation.id
        setActiveId(conversationId)
        await loadConversations()
      } catch (err) {
        setSendError(err.message)
        return
      }
    }

    setMessages((prev) => [...prev, { id: `pending-${Date.now()}`, role: 'user', content: text }])
    try {
      await streamAndPersist(conversationId, text, { selectedText })
    } catch {
      // Error already captured in sendError; the optimistic user message
      // stays in place (still marked pending) rather than being discarded.
    }
  }

  async function regenerate() {
    if (!activeId || sending) return
    const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user')
    if (!lastUserMessage) return

    setRegenerating(true)
    try {
      await streamAndPersist(activeId, lastUserMessage.content, { replaceLast: true })
    } catch {
      // Error already captured in sendError.
    }
  }

  const displayMessages = streamingText
    ? [...messages, { id: 'streaming', role: 'assistant', content: streamingText, streaming: true }]
    : messages

  const thinking = sending && !streamingText

  return {
    conversations,
    conversationsLoading,
    conversationsError,
    activeId,
    messages: displayMessages,
    messagesLoading,
    sending,
    regenerating,
    sendError,
    thinking,
    mode,
    setMode,
    activeMaterialId,
    setActiveMaterialId,
    selectConversation,
    newConversation,
    deleteConversation,
    sendMessage,
    regenerate,
  }
}
