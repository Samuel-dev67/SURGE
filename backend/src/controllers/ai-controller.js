import {
  listConversations,
  getConversation,
  createConversation,
  deleteConversation,
  sendMessage,
} from '../services/ai/conversation-service.js'
import { generateMaterialSummary } from '../services/ai/summary-service.js'
import { generateQuiz } from '../services/ai/quiz-service.js'
import { generateFlashcards } from '../services/ai/flashcard-service.js'
import { getSmartStudyTopics, generateSmartStudyConcept } from '../services/ai/smart-study-service.js'
import { generateVisual } from '../services/ai/visual-service.js'
import { generateResearchAnswer } from '../services/ai/research-service.js'
import { isValidExplanationMode } from '../services/ai/prompt-builder.js'
import {
  isValidMessageContent,
  isValidQuestionCount,
  isValidDifficulty,
  isValidQuestionTypes,
  DEFAULT_QUIZ_QUESTION_COUNT,
  MIN_QUIZ_QUESTION_COUNT,
  MAX_QUIZ_QUESTION_COUNT,
  isValidFlashcardCount,
  DEFAULT_FLASHCARD_COUNT,
  MIN_FLASHCARD_COUNT,
  MAX_FLASHCARD_COUNT,
  isValidSmartStudyTopic,
  isValidSmartStudyCoveredConcepts,
  isValidVisualType,
  isValidVisualTopic,
  VISUAL_TYPES,
  isValidResearchQuery,
  isValidResearchSubjectId,
  MAX_RESEARCH_QUERY_LENGTH,
  isValidChatMaterialId,
  isValidSelectedText,
  MAX_SELECTED_TEXT_LENGTH,
} from '../utils/validators.js'

export async function listConversationsHandler(req, res, next) {
  try {
    const conversations = await listConversations(req.user.id, req.query.subjectId)
    res.json({ conversations })
  } catch (err) {
    next(err)
  }
}

export async function getConversationHandler(req, res, next) {
  try {
    const conversation = await getConversation(req.user.id, req.params.id)
    res.json({ conversation })
  } catch (err) {
    next(err)
  }
}

export async function createConversationHandler(req, res, next) {
  try {
    const { subjectId, title } = req.body || {}
    if (!subjectId) {
      return res.status(400).json({ message: 'subjectId is required.' })
    }
    const conversation = await createConversation(req.user.id, subjectId, title)
    res.status(201).json({ conversation })
  } catch (err) {
    next(err)
  }
}

export async function deleteConversationHandler(req, res, next) {
  try {
    await deleteConversation(req.user.id, req.params.id)
    res.status(204).send()
  } catch (err) {
    next(err)
  }
}

/**
 * Streams the assistant's reply as newline-delimited JSON (NDJSON), one
 * JSON object per line:
 *   {"type":"chunk","text":"..."}      — zero or more, as text arrives
 *   {"type":"done","userMessage":...,"assistantMessage":...,"conversation":...}
 *   {"type":"error","message":"..."}   — only if something fails mid-stream
 *
 * NDJSON rather than raw text so the Sprint 6B frontend can distinguish
 * incremental text from the final persisted message/conversation data
 * without a second round trip.
 */
export async function chatHandler(req, res, next) {
  const { conversationId, message, mode, materialId, selectedText } = req.body || {}

  if (!conversationId) {
    return res.status(400).json({ message: 'conversationId is required.' })
  }
  if (!isValidMessageContent(message)) {
    return res.status(400).json({ message: 'Message is required (max 8000 characters).' })
  }
  if (mode && !isValidExplanationMode(mode)) {
    return res.status(400).json({ message: 'Invalid explanation mode.' })
  }
  // Sprint 8-23: Document Workspace. Both optional — every existing chat
  // caller omits them and behaves exactly as before (subject-wide
  // retrieval, no selection context).
  if (!isValidChatMaterialId(materialId)) {
    return res.status(400).json({ message: 'materialId must be a non-empty string, or omitted.' })
  }
  if (!isValidSelectedText(selectedText)) {
    return res.status(400).json({ message: `selectedText must be a string of at most ${MAX_SELECTED_TEXT_LENGTH} characters, or omitted.` })
  }

  res.writeHead(200, {
    'Content-Type': 'application/x-ndjson',
    'Cache-Control': 'no-cache',
    'Transfer-Encoding': 'chunked',
  })

  try {
    const result = await sendMessage({
      userId: req.user.id,
      conversationId,
      userMessage: message,
      mode: mode || 'simple',
      materialId: materialId || undefined,
      selectedText: selectedText || undefined,
      onChunk: (text) => {
        res.write(`${JSON.stringify({ type: 'chunk', text })}\n`)
      },
    })

    res.write(`${JSON.stringify({ type: 'done', ...result })}\n`)
    res.end()
  } catch (err) {
    // Headers are already sent by this point, so this can't become a
    // normal error-handler response — send a structured error event and
    // end the stream instead of calling next(err).
    //
    // Sprint 8-8 hardening: this bypassed middleware/error-handler.js's
    // "mask the message for an unlabeled/500 error" rule, so a raw
    // Supabase error from e.g. saveMessage() failing mid-turn (status
    // 500, no client-safe message by design) could reach the client
    // verbatim. Applying the same rule here — anything without an
    // explicit non-500 status gets the generic message; a labeled error
    // (400/502/503 from validation or the Gemini call) still surfaces
    // its own message, since those are already written to be user-safe.
    const status = err.status || 500
    const message = status === 500 ? 'Something went wrong on our end.' : err.message
    res.write(`${JSON.stringify({ type: 'error', message })}\n`)
    res.end()
  }
}

/**
 * Material Summary + Key Takeaways (Sprint 8-3). Ownership of materialId
 * is enforced inside generateMaterialSummary() (via materials-service's
 * getMaterial(userId, id), same as every other material-scoped route in
 * this app) — this handler never trusts materialId beyond passing it
 * through with the authenticated user's id.
 */
export async function summarizeHandler(req, res, next) {
  try {
    const { materialId } = req.body || {}

    if (!materialId || typeof materialId !== 'string') {
      return res.status(400).json({ message: 'materialId is required.' })
    }

    const { summary, keyTakeaways, citations, truncated } = await generateMaterialSummary(req.user.id, materialId)

    res.json({ summary, keyTakeaways, citations, truncated })
  } catch (err) {
    next(err)
  }
}

/**
 * AI Quiz Generator (Sprint 8-4). Same ownership convention as
 * summarizeHandler above — generateQuiz() enforces it via
 * materials-service's getMaterial(userId, id); this handler never trusts
 * materialId beyond passing it through with the authenticated user's id.
 *
 * questionCount/difficulty/questionTypes are all validated here before
 * ever reaching quiz-service.js, with sensible defaults so a client can
 * omit them entirely and still get a reasonable quiz.
 */
export async function quizHandler(req, res, next) {
  try {
    const { materialId, questionCount, difficulty, questionTypes } = req.body || {}

    if (!materialId || typeof materialId !== 'string') {
      return res.status(400).json({ message: 'materialId is required.' })
    }

    const resolvedCount = questionCount === undefined ? DEFAULT_QUIZ_QUESTION_COUNT : questionCount
    if (!isValidQuestionCount(resolvedCount)) {
      return res
        .status(400)
        .json({ message: `questionCount must be an integer between ${MIN_QUIZ_QUESTION_COUNT} and ${MAX_QUIZ_QUESTION_COUNT}.` })
    }

    const resolvedDifficulty = difficulty === undefined ? 'medium' : difficulty
    if (!isValidDifficulty(resolvedDifficulty)) {
      return res.status(400).json({ message: 'difficulty must be one of: easy, medium, hard.' })
    }

    const resolvedTypes = questionTypes === undefined ? ['multiple_choice'] : questionTypes
    if (!isValidQuestionTypes(resolvedTypes)) {
      return res.status(400).json({ message: 'questionTypes must be a non-empty array of strings.' })
    }

    const { questions, truncated } = await generateQuiz(req.user.id, {
      materialId,
      questionCount: resolvedCount,
      difficulty: resolvedDifficulty,
      questionTypes: resolvedTypes,
    })

    res.json({ questions, questionCount: questions.length, difficulty: resolvedDifficulty, truncated })
  } catch (err) {
    next(err)
  }
}

/**
 * AI Flashcard Generator (Sprint 8-5). Same ownership convention as
 * summarizeHandler/quizHandler above — generateFlashcards() enforces it
 * via materials-service's getMaterial(userId, id); this handler never
 * trusts materialId beyond passing it through with the authenticated
 * user's id.
 *
 * flashcardCount is validated here before ever reaching
 * flashcard-service.js, with a sensible default so a client can omit it
 * entirely and still get a reasonable deck.
 */
export async function flashcardsHandler(req, res, next) {
  try {
    const { materialId, flashcardCount } = req.body || {}

    if (!materialId || typeof materialId !== 'string') {
      return res.status(400).json({ message: 'materialId is required.' })
    }

    const resolvedCount = flashcardCount === undefined ? DEFAULT_FLASHCARD_COUNT : flashcardCount
    if (!isValidFlashcardCount(resolvedCount)) {
      return res
        .status(400)
        .json({ message: `flashcardCount must be an integer between ${MIN_FLASHCARD_COUNT} and ${MAX_FLASHCARD_COUNT}.` })
    }

    const { flashcards, truncated } = await generateFlashcards(req.user.id, {
      materialId,
      flashcardCount: resolvedCount,
    })

    res.json({ flashcards, flashcardCount: flashcards.length, truncated })
  } catch (err) {
    next(err)
  }
}

/**
 * Smart Study (Sprint 8-12) — topic list. Ownership of materialId is
 * enforced inside getSmartStudyTopics() (via notes-service's
 * getMaterialNotes -> materials-service's getMaterial(userId, id)), same
 * convention as every other material-scoped handler in this file. Never
 * calls Gemini (reads saved notes only), so it isn't behind the AI
 * rate limiter in routes/ai.js.
 */
export async function smartStudyTopicsHandler(req, res, next) {
  try {
    const { topics } = await getSmartStudyTopics(req.user.id, req.params.materialId)
    res.json({ topics })
  } catch (err) {
    next(err)
  }
}

/**
 * Smart Study (Sprint 8-12) — one concept step (explanation + example +
 * interactive question). Same ownership convention as
 * summarizeHandler/quizHandler/flashcardsHandler above — enforced inside
 * generateSmartStudyConcept() via materials-service's getMaterial(userId, id).
 *
 * `topic`/`coveredConcepts` are both optional — omitting `topic` starts
 * (or continues) a "whole material" session; `coveredConcepts` is only
 * meaningful for that whole-material case (see prompt-builder.js's
 * buildSmartStudyConceptPrompt) but is harmless to pass either way.
 */
export async function smartStudyConceptHandler(req, res, next) {
  try {
    const { materialId, mode, topic, coveredConcepts } = req.body || {}

    if (!materialId || typeof materialId !== 'string') {
      return res.status(400).json({ message: 'materialId is required.' })
    }

    const resolvedMode = mode || 'simple'
    if (!isValidExplanationMode(resolvedMode)) {
      return res.status(400).json({ message: 'Invalid explanation mode.' })
    }

    if (!isValidSmartStudyTopic(topic)) {
      return res.status(400).json({ message: 'topic must be a non-empty string, or omitted.' })
    }

    if (!isValidSmartStudyCoveredConcepts(coveredConcepts)) {
      return res.status(400).json({ message: 'coveredConcepts must be an array of short strings, or omitted.' })
    }

    const { concept, truncated } = await generateSmartStudyConcept(req.user.id, {
      materialId,
      mode: resolvedMode,
      topic: topic || null,
      coveredConcepts: coveredConcepts || [],
    })

    res.json({ concept, truncated })
  } catch (err) {
    next(err)
  }
}

/**
 * Visual Learning (Sprint 8-15) — generates one structured diagram
 * (concept map, flowchart, hierarchy, or compare/contrast) for a
 * material. Same ownership convention as every other material-scoped
 * handler in this file — enforced inside generateVisual() via
 * materials-service's getMaterial(userId, id); this handler never trusts
 * materialId beyond passing it through with the authenticated user's id.
 *
 * `visualType` is required (no default — the frontend always sends one
 * the student picked, matching Part 7/Part 8's "choose visual type"
 * flow). `topic` is optional, same as Smart Study's.
 */
export async function visualHandler(req, res, next) {
  try {
    const { materialId, visualType, topic } = req.body || {}

    if (!materialId || typeof materialId !== 'string') {
      return res.status(400).json({ message: 'materialId is required.' })
    }

    if (!isValidVisualType(visualType)) {
      return res.status(400).json({ message: `visualType must be one of: ${VISUAL_TYPES.join(', ')}.` })
    }

    if (!isValidVisualTopic(topic)) {
      return res.status(400).json({ message: 'topic must be a non-empty string, or omitted.' })
    }

    const { visual, truncated } = await generateVisual(req.user.id, {
      materialId,
      visualType,
      topic: topic || null,
    })

    res.json({ visual, truncated })
  } catch (err) {
    next(err)
  }
}

/**
 * Web Research (Sprint 8-16) — grounds an answer in a live web search,
 * optionally combined with the student's own material for a subject
 * (Part 16). Never trusts `subjectId` beyond passing it through with the
 * authenticated user's id; ownership is enforced inside
 * generateResearchAnswer() via subjects-service's getSubject(userId, id),
 * same convention as every other subject-scoped handler in this app.
 *
 * Unlike /chat, this is a plain JSON request/response — one search plus
 * one Gemini call per request (Part 11), not a stream — so no NDJSON
 * handling is needed here.
 */
export async function researchHandler(req, res, next) {
  try {
    const { query, subjectId } = req.body || {}

    if (!isValidResearchQuery(query)) {
      return res
        .status(400)
        .json({ message: `A research question is required (max ${MAX_RESEARCH_QUERY_LENGTH} characters).` })
    }
    if (!isValidResearchSubjectId(subjectId)) {
      return res.status(400).json({ message: 'subjectId must be a non-empty string, or omitted.' })
    }

    const result = await generateResearchAnswer(req.user.id, { query, subjectId: subjectId || undefined })

    res.json(result)
  } catch (err) {
    next(err)
  }
}
