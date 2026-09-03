import { supabaseAdmin } from '../../db/supabase-client.js'
import { getMaterial } from '../materials/materials-service.js'
import { logActivity } from './study-activity-service.js'
import { initialCardState, scheduleReview, isValidRating } from './fsrs-scheduler.js'

/**
 * Sprint 8-21: FSRS Spaced Repetition.
 *
 * Persistence + scheduling layer sitting on top of flashcard-service.js's
 * existing Gemini generation (unchanged this sprint — see its own header
 * comment). This module owns everything flashcard-service.js explicitly
 * does not: stable card identity, review history, FSRS state, and
 * scheduling. The AI generates content; this app owns persistence and
 * scheduling — never the reverse (a persisted card's due/stability/
 * difficulty/state are only ever written here, using scheduleReview()'s
 * output, and are never accepted from client/AI input).
 *
 * Same ownership convention as every other service in this app:
 * supabaseAdmin uses the service-role key and bypasses RLS, so every
 * query here filters by user_id explicitly (never trusting client-
 * supplied ids alone) — RLS (migration 0017) is the second, independent
 * line of defense, not the only one.
 */

const MAX_DUE_LIMIT = 200
const DEFAULT_DUE_LIMIT = 50

function toCardState(row) {
  return {
    due: row.due,
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: row.elapsed_days,
    scheduled_days: row.scheduled_days,
    learning_steps: row.learning_steps,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state,
    last_review: row.last_review,
  }
}

/**
 * Persists a batch of freshly-generated (question/answer/citations)
 * flashcards for a material as real, reviewable FSRS cards.
 *
 * Ownership of `materialId` is verified via getMaterial() before
 * anything is written — a card can never be attached to a material the
 * caller doesn't own.
 *
 * Deduplicated by (user_id, material_id, question): re-generating a deck
 * for the same material and saving it again does not create duplicate
 * card identities for questions that already exist — it leaves the
 * existing card (and its real review history/FSRS state) untouched and
 * only inserts genuinely new questions. This is what "stable identity,
 * no duplicate card state on repeated saves" (PRD requirement) means in
 * practice, since Gemini has no stable id of its own to key on.
 *
 * @param {string} userId
 * @param {string} materialId
 * @param {Array<{ question: string, answer: string, citations?: object[] }>} flashcards
 * @returns {Promise<{ savedCount: number, skippedCount: number, cards: object[] }>}
 */
export async function persistFlashcards(userId, materialId, flashcards) {
  const material = await getMaterial(userId, materialId)

  const clean = (Array.isArray(flashcards) ? flashcards : [])
    .map((c) => ({
      question: typeof c?.question === 'string' ? c.question.trim() : '',
      answer: typeof c?.answer === 'string' ? c.answer.trim() : '',
      citations: Array.isArray(c?.citations) ? c.citations : [],
    }))
    .filter((c) => c.question && c.answer)

  if (clean.length === 0) {
    return { savedCount: 0, skippedCount: 0, cards: [] }
  }

  const { data: existing, error: existingError } = await supabaseAdmin
    .from('flashcards')
    .select('question')
    .eq('user_id', userId)
    .eq('material_id', materialId)

  if (existingError) throw Object.assign(new Error(existingError.message), { status: 500 })

  const existingQuestions = new Set((existing || []).map((r) => r.question))
  const toInsert = clean.filter((c) => !existingQuestions.has(c.question))

  if (toInsert.length === 0) {
    return { savedCount: 0, skippedCount: clean.length, cards: [] }
  }

  const now = new Date()
  const emptyState = initialCardState(now)

  const rows = toInsert.map((c) => ({
    user_id: userId,
    material_id: materialId,
    subject_id: material.subject_id || null,
    question: c.question,
    answer: c.answer,
    citations: c.citations,
    due: emptyState.due,
    stability: emptyState.stability,
    difficulty: emptyState.difficulty,
    elapsed_days: emptyState.elapsed_days,
    scheduled_days: emptyState.scheduled_days,
    learning_steps: emptyState.learning_steps,
    reps: emptyState.reps,
    lapses: emptyState.lapses,
    state: emptyState.state,
    last_review: emptyState.last_review,
  }))

  const { data, error } = await supabaseAdmin.from('flashcards').insert(rows).select()
  if (error) throw Object.assign(new Error(error.message), { status: 500 })

  return {
    savedCount: data.length,
    skippedCount: clean.length - toInsert.length,
    cards: data,
  }
}

/**
 * All persisted cards for a material, ownership-checked, ordered by due
 * date (soonest first) — matches the due-queue's own ordering so the
 * "all cards" view and the "due" view read consistently.
 */
export async function listFlashcardsForMaterial(userId, materialId) {
  await getMaterial(userId, materialId)

  const { data, error } = await supabaseAdmin
    .from('flashcards')
    .select('*')
    .eq('user_id', userId)
    .eq('material_id', materialId)
    .order('due', { ascending: true })

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data || []
}

/**
 * The real due queue: persisted cards whose `due` timestamp has passed,
 * optionally scoped to one material. This is the only source of "cards
 * due today" — never a randomly regenerated Gemini deck (per PRD
 * requirement 5).
 *
 * @param {string} userId
 * @param {object} [params]
 * @param {string} [params.materialId] - scope to one material; omit for account-wide
 * @param {number} [params.limit]
 */
export async function getDueFlashcards(userId, { materialId, limit = DEFAULT_DUE_LIMIT } = {}) {
  if (materialId) await getMaterial(userId, materialId)

  const boundedLimit = Math.max(1, Math.min(limit, MAX_DUE_LIMIT))

  let query = supabaseAdmin
    .from('flashcards')
    .select('*')
    .eq('user_id', userId)
    .lte('due', new Date().toISOString())
    .order('due', { ascending: true })
    .limit(boundedLimit)

  if (materialId) query = query.eq('material_id', materialId)

  const { data, error } = await query
  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data || []
}

/**
 * Real counts backing "cards due," never fabricated (per PRD requirement
 * 9): due-now count, total persisted cards, and cards reviewed at least
 * once (a proxy for "in progress" vs. brand-new). Scoped to one material
 * when provided, account-wide otherwise.
 */
export async function getFlashcardReviewStats(userId, { materialId } = {}) {
  if (materialId) await getMaterial(userId, materialId)

  let totalQuery = supabaseAdmin.from('flashcards').select('id', { count: 'exact', head: true }).eq('user_id', userId)
  let dueQuery = supabaseAdmin
    .from('flashcards')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .lte('due', new Date().toISOString())
  let reviewedQuery = supabaseAdmin
    .from('flashcards')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gt('reps', 0)

  if (materialId) {
    totalQuery = totalQuery.eq('material_id', materialId)
    dueQuery = dueQuery.eq('material_id', materialId)
    reviewedQuery = reviewedQuery.eq('material_id', materialId)
  }

  const [{ count: totalCards, error: totalError }, { count: dueCount, error: dueError }, { count: reviewedCards, error: reviewedError }] =
    await Promise.all([totalQuery, dueQuery, reviewedQuery])

  if (totalError) throw Object.assign(new Error(totalError.message), { status: 500 })
  if (dueError) throw Object.assign(new Error(dueError.message), { status: 500 })
  if (reviewedError) throw Object.assign(new Error(reviewedError.message), { status: 500 })

  return {
    totalCards: totalCards ?? 0,
    dueCount: dueCount ?? 0,
    reviewedCards: reviewedCards ?? 0,
  }
}

/**
 * Reviews one card: loads it scoped to (id, user_id) — a card belonging
 * to another user is never fetched here, so it can never be reviewed
 * through this API regardless of what id is supplied (per PRD's security
 * requirement) — computes the real FSRS schedule via scheduleReview(),
 * persists both the updated card and an append-only review log row, and
 * returns the updated card.
 *
 * If the database write fails, this throws rather than returning a
 * success shape — the caller (controller) never reports a successful
 * review the database didn't actually persist (per PRD requirement 6).
 *
 * @param {string} userId
 * @param {string} cardId
 * @param {number} rating - 1 (Again) .. 4 (Easy)
 */
export async function reviewFlashcard(userId, cardId, rating) {
  if (!isValidRating(rating)) {
    throw Object.assign(new Error('rating must be an integer between 1 (Again) and 4 (Easy).'), { status: 400 })
  }

  const { data: existingCard, error: fetchError } = await supabaseAdmin
    .from('flashcards')
    .select('*')
    .eq('id', cardId)
    .eq('user_id', userId)
    .maybeSingle()

  if (fetchError) throw Object.assign(new Error(fetchError.message), { status: 500 })
  if (!existingCard) throw Object.assign(new Error('Flashcard not found.'), { status: 404 })

  const now = new Date()
  const { card: nextState, log } = scheduleReview(toCardState(existingCard), rating, now)

  const { data: updatedCard, error: updateError } = await supabaseAdmin
    .from('flashcards')
    .update({
      due: nextState.due,
      stability: nextState.stability,
      difficulty: nextState.difficulty,
      elapsed_days: nextState.elapsed_days,
      scheduled_days: nextState.scheduled_days,
      learning_steps: nextState.learning_steps,
      reps: nextState.reps,
      lapses: nextState.lapses,
      state: nextState.state,
      last_review: nextState.last_review,
    })
    .eq('id', cardId)
    .eq('user_id', userId)
    .select()
    .single()

  // A failed write here must not report a false success (PRD requirement
  // 6) — this throws a real 500 rather than returning fabricated state.
  if (updateError) throw Object.assign(new Error(updateError.message), { status: 500 })

  const { error: reviewInsertError } = await supabaseAdmin.from('flashcard_reviews').insert({
    card_id: cardId,
    user_id: userId,
    rating,
    state_before: log.stateBefore,
    state_after: log.stateAfter,
    due_after: log.dueAfter,
    stability_after: log.stabilityAfter,
    difficulty_after: log.difficultyAfter,
    elapsed_days: log.elapsedDays,
    scheduled_days: log.scheduledDays,
    reviewed_at: now.toISOString(),
  })

  // The card's own scheduling state is already correctly persisted above
  // — a review-log write failure is logged but does not roll back or
  // falsely fail the review the student just completed, since the card's
  // due date has genuinely moved and re-showing it would contradict that.
  if (reviewInsertError) {
    console.error('[flashcard-review-service] failed to persist review log:', reviewInsertError.message)
  }

  return updatedCard
}

/**
 * Logs a real 'flashcard_review_session_completed' study_activity event
 * (migration 0018) — called by the controller once a review session ends
 * with at least one real review recorded. Fire-and-forget by the same
 * convention as every other logActivity() call site in this app; a
 * logging failure must never fail the review session itself.
 */
export async function logReviewSessionActivity(userId, { subjectId, materialId, reviewedCount }) {
  if (!reviewedCount || reviewedCount <= 0) return
  try {
    await logActivity(userId, {
      subjectId,
      materialId,
      activityType: 'flashcard_review_session_completed',
      itemCount: reviewedCount,
    })
  } catch (err) {
    console.error('[flashcard-review-service] failed to log review session activity:', err.message)
  }
}
