import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { requireAuth } from '../middleware/require-auth.js'
import {
  listConversationsHandler,
  getConversationHandler,
  createConversationHandler,
  deleteConversationHandler,
  chatHandler,
  summarizeHandler,
  quizHandler,
  flashcardsHandler,
  smartStudyTopicsHandler,
  smartStudyConceptHandler,
  visualHandler,
  researchHandler,
} from '../controllers/ai-controller.js'

const router = Router()

router.use(requireAuth)

// Sprint 8-8: server.js's general API limiter (300 req/15min) has
// applied to every route, including these, since it was introduced —
// its own comment already flagged AI routes as "the most
// expensive/abusable surface" and promised a dedicated stricter limiter
// "once they exist," but one was never actually added once ai.js was
// built. Each of these four calls Gemini (a real per-request cost) and,
// for /chat and /summarize, an embedding call on top — a much lower
// budget than the general limiter is appropriate. Read-only conversation
// routes (list/get/delete) stay under the general limiter only, same as
// every other non-AI route.
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many AI requests. Please wait a few minutes and try again.' },
})

router.post('/chat', aiLimiter, chatHandler)
router.post('/summarize', aiLimiter, summarizeHandler)
router.post('/quiz', aiLimiter, quizHandler)
router.post('/flashcards', aiLimiter, flashcardsHandler)
// Sprint 8-12: Smart Study. /smart-study/concept calls Gemini (a concept
// step), so it shares the same aiLimiter budget as summarize/quiz/
// flashcards above. /smart-study/topics/:materialId only reads saved
// notes — no Gemini call — so, like the read-only conversation routes
// below, it stays under the general API limiter only.
router.post('/smart-study/concept', aiLimiter, smartStudyConceptHandler)
router.get('/smart-study/topics/:materialId', smartStudyTopicsHandler)
// Sprint 8-15: Visual Learning. One Gemini call per request (a
// structured diagram), same cost profile as quiz/flashcards/summarize —
// shares the same aiLimiter budget rather than a second rate-limit
// architecture (Part 13's explicit "do not create a second rate-limit
// architecture").
router.post('/visual', aiLimiter, visualHandler)
// Sprint 8-16: Web Research. One search + one Gemini call per request,
// same cost profile as quiz/flashcards/summarize/visual — shares the
// same aiLimiter budget rather than a second rate-limit architecture for
// the search provider (Part 11's explicit "do not create an entirely
// separate rate-limiting architecture"). This also bounds the search
// provider itself, since a request never reaches searchWeb() without
// first clearing this limiter.
router.post('/research', aiLimiter, researchHandler)
router.post('/conversations', createConversationHandler)
router.get('/conversations', listConversationsHandler)
router.get('/conversations/:id', getConversationHandler)
router.delete('/conversations/:id', deleteConversationHandler)

export default router
