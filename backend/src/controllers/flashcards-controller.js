import {
  persistFlashcards,
  listFlashcardsForMaterial,
  getDueFlashcards,
  getFlashcardReviewStats,
  reviewFlashcard,
  logReviewSessionActivity,
} from '../services/study/flashcard-review-service.js'
import { isValidFlashcardsPayload, isValidReviewRating } from '../utils/validators.js'

/**
 * Sprint 8-21: FSRS Spaced Repetition. Same ownership convention as
 * ai-controller.js/notes-controller.js — every handler passes through
 * req.user.id and never trusts a client-supplied user id; ownership of
 * materialId/cardId is enforced inside flashcard-review-service.js.
 */

/**
 * Persists a batch of already-generated flashcards (from POST
 * /api/ai/flashcards) as real, reviewable FSRS cards. Deliberately a
 * separate endpoint from generation — flashcard-service.js's Gemini call
 * is unchanged this sprint (still ephemeral by default); persistence is
 * an explicit follow-up action so a student who only wants a disposable
 * study pass (the existing flashcards.jsx flow) isn't forced into
 * building up FSRS history they never asked for.
 */
export async function saveFlashcardsHandler(req, res, next) {
  try {
    const { materialId, flashcards } = req.body || {}

    if (!materialId || typeof materialId !== 'string') {
      return res.status(400).json({ message: 'materialId is required.' })
    }
    if (!isValidFlashcardsPayload(flashcards)) {
      return res.status(400).json({ message: 'flashcards must be a non-empty array of { question, answer } objects.' })
    }

    const { savedCount, skippedCount, cards } = await persistFlashcards(req.user.id, materialId, flashcards)
    res.json({ savedCount, skippedCount, cards })
  } catch (err) {
    next(err)
  }
}

export async function listFlashcardsHandler(req, res, next) {
  try {
    const { materialId } = req.params
    const cards = await listFlashcardsForMaterial(req.user.id, materialId)
    res.json({ cards })
  } catch (err) {
    next(err)
  }
}

/**
 * The real due queue (PRD requirement 5) — GET /api/flashcards/due,
 * optionally scoped to one material via ?materialId=.
 */
export async function dueFlashcardsHandler(req, res, next) {
  try {
    const { materialId, limit } = req.query
    const parsedLimit = limit !== undefined ? Number(limit) : undefined

    if (limit !== undefined && (!Number.isInteger(parsedLimit) || parsedLimit <= 0)) {
      return res.status(400).json({ message: 'limit must be a positive integer.' })
    }

    const cards = await getDueFlashcards(req.user.id, {
      materialId: typeof materialId === 'string' ? materialId : undefined,
      limit: parsedLimit,
    })
    res.json({ cards, dueCount: cards.length })
  } catch (err) {
    next(err)
  }
}

export async function flashcardStatsHandler(req, res, next) {
  try {
    const { materialId } = req.query
    const stats = await getFlashcardReviewStats(req.user.id, {
      materialId: typeof materialId === 'string' ? materialId : undefined,
    })
    res.json(stats)
  } catch (err) {
    next(err)
  }
}

/**
 * Records one real FSRS review: persists the review, updates FSRS state,
 * calculates/persists the next due date, and returns the updated card
 * (PRD requirement 6). A failed database write throws inside
 * reviewFlashcard() and is forwarded to the error handler — this handler
 * never fabricates a success response for a review that wasn't actually
 * persisted.
 */
export async function reviewFlashcardHandler(req, res, next) {
  try {
    const { cardId } = req.params
    const { rating } = req.body || {}

    if (!isValidReviewRating(rating)) {
      return res.status(400).json({ message: 'rating must be an integer between 1 (Again) and 4 (Easy).' })
    }

    const card = await reviewFlashcard(req.user.id, cardId, rating)
    res.json({ card })
  } catch (err) {
    next(err)
  }
}

/**
 * Logs a real study_activity event for a completed review session (see
 * migration 0018). Called once by the client when the due queue is
 * emptied — reviewedCount must reflect real reviews already recorded via
 * reviewFlashcardHandler above, never an invented count.
 */
export async function reviewSessionCompleteHandler(req, res, next) {
  try {
    const { subjectId, materialId, reviewedCount } = req.body || {}

    if (!Number.isInteger(reviewedCount) || reviewedCount <= 0) {
      return res.status(400).json({ message: 'reviewedCount must be a positive integer.' })
    }

    await logReviewSessionActivity(req.user.id, {
      subjectId: typeof subjectId === 'string' ? subjectId : undefined,
      materialId: typeof materialId === 'string' ? materialId : undefined,
      reviewedCount,
    })
    res.status(204).end()
  } catch (err) {
    next(err)
  }
}
