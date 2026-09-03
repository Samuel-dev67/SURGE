import { GoogleGenerativeAI } from '@google/generative-ai'

const GEMINI_API_KEY = process.env.GEMINI_API_KEY
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash'

let client = null
function getClient() {
  if (!GEMINI_API_KEY) {
    throw Object.assign(new Error('AI is not configured yet (missing GEMINI_API_KEY).'), { status: 503 })
  }
  if (!client) client = new GoogleGenerativeAI(GEMINI_API_KEY)
  return client
}

/**
 * Gemini Service
 * --------------
 * The ONLY module permitted to import/call the Gemini SDK. Conversation
 * Service (and nothing else) calls into this. Swapping models or even
 * providers later means changing this file's internals — callers only
 * ever see `generateReplyStream({ systemPrompt, history, userMessage })`
 * and an async iterable of text chunks, regardless of what's underneath.
 *
 * @param {object} params
 * @param {string} params.systemPrompt
 * @param {Array<{role: 'user'|'assistant', content: string}>} params.history
 * @param {string} params.userMessage
 * @returns {AsyncGenerator<string>} yields text chunks as they arrive
 */
export async function* generateReplyStream({ systemPrompt, history, userMessage }) {
  const model = getClient().getGenerativeModel({
    model: GEMINI_MODEL,
    systemInstruction: systemPrompt,
  })

  // Gemini's chat history format: 'model' instead of 'assistant'.
  const geminiHistory = history.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }))

  const chat = model.startChat({ history: geminiHistory })

  let result
  try {
    result = await chat.sendMessageStream(userMessage)
  } catch (err) {
    throw Object.assign(new Error(`Gemini request failed: ${err.message}`), { status: 502 })
  }

  for await (const chunk of result.stream) {
    const text = chunk.text()
    if (text) yield text
  }
}

/**
 * One-shot (non-streaming, non-chat) generation — added in Sprint 8-3 for
 * Material Summary/Key Takeaways, which need a single structured JSON
 * response rather than an incremental chat stream. Still the only
 * function here that talks to the Gemini SDK; conversation-service.js
 * keeps using generateReplyStream() above and is untouched.
 *
 * @param {object} params
 * @param {string} params.systemPrompt
 * @param {string} params.userMessage
 * @param {boolean} [params.json] - when true, asks Gemini to return
 *   `application/json` (via generationConfig.responseMimeType) so the
 *   caller can JSON.parse() the result directly instead of scraping it
 *   out of prose/markdown fences.
 * @returns {Promise<string>} the full response text
 */
export async function generateOnce({ systemPrompt, userMessage, json = false }) {
  const model = getClient().getGenerativeModel({
    model: GEMINI_MODEL,
    systemInstruction: systemPrompt,
    ...(json ? { generationConfig: { responseMimeType: 'application/json' } } : {}),
  })

  let result
  try {
    result = await model.generateContent(userMessage)
  } catch (err) {
    throw Object.assign(new Error(`Gemini request failed: ${err.message}`), { status: 502 })
  }

  return result.response.text()
}
