import { apiFetch } from '@/lib/api'
import { supabase } from '@/lib/supabase'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000'

export function listConversations(subjectId) {
  const query = subjectId ? `?subjectId=${encodeURIComponent(subjectId)}` : ''
  return apiFetch(`/api/ai/conversations${query}`)
}

export function getConversation(id) {
  return apiFetch(`/api/ai/conversations/${id}`)
}

export function createConversation(subjectId, title) {
  return apiFetch('/api/ai/conversations', {
    method: 'POST',
    body: JSON.stringify({ subjectId, title }),
  })
}

export function deleteConversation(id) {
  return apiFetch(`/api/ai/conversations/${id}`, { method: 'DELETE' })
}

/**
 * Material Summary + Key Takeaways (Sprint 8-3). Non-streaming — one
 * request, one JSON response — unlike sendMessage() below, so this can
 * go through the shared apiFetch() helper directly.
 *
 * @param {string} materialId
 * @returns {Promise<{ summary: string, keyTakeaways: string[], citations: Array<object>, truncated: boolean }>}
 */
export function summarizeMaterial(materialId) {
  return apiFetch('/api/ai/summarize', {
    method: 'POST',
    body: JSON.stringify({ materialId }),
  })
}

/**
 * Quiz Generator (Sprint 8-4). Same shape as summarizeMaterial() above —
 * one request, one JSON response.
 *
 * @param {object} params
 * @param {string} params.materialId
 * @param {number} [params.questionCount]
 * @param {'easy'|'medium'|'hard'} [params.difficulty]
 * @returns {Promise<{ questions: object[], questionCount: number, difficulty: string, truncated: boolean }>}
 */
export function generateQuiz({ materialId, questionCount, difficulty }) {
  return apiFetch('/api/ai/quiz', {
    method: 'POST',
    body: JSON.stringify({ materialId, questionCount, difficulty, questionTypes: ['multiple_choice'] }),
  })
}

/**
 * Flashcard Generator (Sprint 8-5). Same shape as generateQuiz() above —
 * one request, one JSON response.
 *
 * @param {object} params
 * @param {string} params.materialId
 * @param {number} [params.flashcardCount]
 * @returns {Promise<{ flashcards: object[], flashcardCount: number, truncated: boolean }>}
 */
export function generateFlashcards({ materialId, flashcardCount }) {
  return apiFetch('/api/ai/flashcards', {
    method: 'POST',
    body: JSON.stringify({ materialId, flashcardCount }),
  })
}

/**
 * Streams a chat reply as NDJSON (see backend ai-controller.js). Can't
 * use the shared apiFetch() helper — it awaits response.json() on the
 * whole body; this reads the stream incrementally via the Fetch API's
 * ReadableStream, parsing newline-delimited JSON events as they arrive:
 *   {"type":"chunk","text":"..."}                          -> onChunk(text)
 *   {"type":"done", userMessage, assistantMessage, conversation}
 *   {"type":"error","message":"..."}                        -> throws
 *
 * @param {object} params
 * @param {string} params.conversationId
 * @param {string} params.message
 * @param {string} [params.mode]
 * @param {string} [params.materialId] - Sprint 8-23: Document Workspace.
 *   When set, scopes retrieval to this one material (see backend
 *   conversation-service.js) instead of the whole subject.
 * @param {string} [params.selectedText] - Sprint 8-23: Document Workspace.
 *   Text highlighted in the active material's viewer, sent as additional
 *   (not primary) context for this one turn only.
 * @param {(text: string) => void} [params.onChunk]
 * @returns {Promise<{ userMessage: object, assistantMessage: object, conversation: object }>}
 */
export async function sendMessage({ conversationId, message, mode, materialId, selectedText, onChunk }) {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token

  let response
  try {
    response = await fetch(`${API_BASE_URL}/api/ai/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ conversationId, message, mode, materialId, selectedText }),
    })
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.')
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.message || `Request failed with status ${response.status}`)
  }
  if (!response.body) {
    throw new Error('Streaming is not supported in this browser.')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let result = null

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    let newlineIndex
    while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newlineIndex).trim()
      buffer = buffer.slice(newlineIndex + 1)
      if (!line) continue

      let event
      try {
        event = JSON.parse(line)
      } catch {
        continue // Skip a malformed line rather than failing the whole stream.
      }

      if (event.type === 'chunk') {
        onChunk?.(event.text)
      } else if (event.type === 'done') {
        result = event
      } else if (event.type === 'error') {
        throw new Error(event.message || 'The AI service returned an error.')
      }
    }
  }

  if (!result) {
    throw new Error('The response ended unexpectedly. Please try again.')
  }
  return result
}
