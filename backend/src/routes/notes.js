import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { requireAuth } from '../middleware/require-auth.js'
import { generateHandler, regenerateSectionHandler, getHandler, saveHandler } from '../controllers/notes-controller.js'

const router = Router()

router.use(requireAuth)

// Same reasoning/config as routes/ai.js's aiLimiter — /generate and the
// per-section /regenerate route both call Gemini, a real per-request
// cost, so they get the same stricter budget as summarize/quiz/flashcards
// rather than the general API limiter alone. GET (read saved notes) and
// PUT (save a client-side edit) never call Gemini, so they stay under the
// general limiter only, same as every other read/write route in this app.
const notesAiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many AI requests. Please wait a few minutes and try again.' },
})

router.post('/generate', notesAiLimiter, generateHandler)
router.post('/:materialId/sections/regenerate', notesAiLimiter, regenerateSectionHandler)
router.get('/:materialId', getHandler)
router.put('/:materialId', saveHandler)

export default router
