import { Router } from 'express'
import { requireAuth } from '../middleware/require-auth.js'
import {
  saveFlashcardsHandler,
  listFlashcardsHandler,
  dueFlashcardsHandler,
  flashcardStatsHandler,
  reviewFlashcardHandler,
  reviewSessionCompleteHandler,
} from '../controllers/flashcards-controller.js'

const router = Router()

router.use(requireAuth)

// No Gemini call on any route here — persistence/scheduling only (the
// actual generation call stays on POST /api/ai/flashcards under
// routes/ai.js's aiLimiter). These stay under the general API limiter
// only, same as every other non-AI write route in this app.
router.post('/save', saveFlashcardsHandler)
router.get('/due', dueFlashcardsHandler)
router.get('/stats', flashcardStatsHandler)
router.post('/review-session-complete', reviewSessionCompleteHandler)
router.get('/:materialId', listFlashcardsHandler)
router.post('/:cardId/review', reviewFlashcardHandler)

export default router
