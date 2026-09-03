import { fsrs, generatorParameters, createEmptyCard, Rating, State } from 'ts-fsrs'

/**
 * Sprint 8-21: FSRS Spaced Repetition.
 *
 * Thin, isolated wrapper around the `ts-fsrs` library (a free, MIT-
 * licensed, zero-dependency npm implementation of the real FSRS
 * algorithm — not a hand-rolled "review again in N days" heuristic, per
 * the sprint brief's explicit requirement). Everything above this module
 * (flashcard-review-service.js) only ever talks to plain persisted
 * fields (due, stability, difficulty, elapsed_days, scheduled_days,
 * learning_steps, reps, lapses, state, last_review) and never imports
 * `ts-fsrs` directly — this is the one place library-specific types are
 * constructed/read, so a future library swap only touches this file.
 *
 * `generatorParameters({ enable_fuzz: false })`: fuzz randomizes the
 * exact due date by a few percent to avoid clumping — reasonable for a
 * consumer app but makes scheduling non-deterministic, which this
 * project's test suite (test-fsrs-scheduler.mjs) needs to assert exact
 * outputs against. Disabled for predictability; the scheduling math
 * itself is unaffected.
 */
const scheduler = fsrs(generatorParameters({ enable_fuzz: false }))

export const RATING = Object.freeze({
  AGAIN: Rating.Again, // 1
  HARD: Rating.Hard, // 2
  GOOD: Rating.Good, // 3
  EASY: Rating.Easy, // 4
})

export const CARD_STATE = Object.freeze({
  NEW: State.New, // 0
  LEARNING: State.Learning, // 1
  REVIEW: State.Review, // 2
  RELEARNING: State.Relearning, // 3
})

const VALID_RATINGS = new Set([RATING.AGAIN, RATING.HARD, RATING.GOOD, RATING.EASY])

export function isValidRating(rating) {
  return Number.isInteger(rating) && VALID_RATINGS.has(rating)
}

/**
 * The FSRS state for a brand-new, never-reviewed card — used when a
 * flashcard is first persisted (see flashcard-review-service.js's
 * persistFlashcards). `due` defaults to now, so a new card is
 * immediately eligible for review rather than hidden until some future
 * date — matches this app's "never invent state the data doesn't
 * support" rule: a card nobody has reviewed yet has no real reason to be
 * scheduled in the future.
 *
 * @returns {{due: Date, stability: number, difficulty: number, elapsed_days: number, scheduled_days: number, learning_steps: number, reps: number, lapses: number, state: number, last_review: Date|null}}
 */
export function initialCardState(now = new Date()) {
  const card = createEmptyCard(now)
  return {
    due: card.due,
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ?? null,
  }
}

/**
 * Runs one real FSRS review: given a card's current persisted state, a
 * rating, and the review time, returns the new persisted state plus a
 * log record describing what happened. This is a pure function over its
 * inputs (no I/O) so it's directly unit-testable without a live
 * Supabase/AI connection — same "pure scheduling logic, testable in
 * isolation" split as prompt-builder.js's parse functions.
 *
 * @param {object} cardState - a row's current FSRS columns, as persisted
 * @param {number} rating - one of RATING.AGAIN/HARD/GOOD/EASY
 * @param {Date} [now]
 * @returns {{ card: object, log: { rating: number, stateBefore: number, stateAfter: number, dueAfter: Date, stabilityAfter: number, difficultyAfter: number, elapsedDays: number, scheduledDays: number } }}
 */
export function scheduleReview(cardState, rating, now = new Date()) {
  if (!isValidRating(rating)) {
    throw Object.assign(new Error('Invalid review rating.'), { status: 400 })
  }

  const fsrsCard = {
    due: new Date(cardState.due),
    stability: cardState.stability,
    difficulty: cardState.difficulty,
    elapsed_days: cardState.elapsed_days,
    scheduled_days: cardState.scheduled_days,
    learning_steps: cardState.learning_steps ?? 0,
    reps: cardState.reps,
    lapses: cardState.lapses,
    state: cardState.state,
    last_review: cardState.last_review ? new Date(cardState.last_review) : undefined,
  }

  const stateBefore = fsrsCard.state
  const { card: updated, log } = scheduler.next(fsrsCard, now, rating)

  return {
    card: {
      due: updated.due,
      stability: updated.stability,
      difficulty: updated.difficulty,
      elapsed_days: updated.elapsed_days,
      scheduled_days: updated.scheduled_days,
      learning_steps: updated.learning_steps,
      reps: updated.reps,
      lapses: updated.lapses,
      state: updated.state,
      last_review: updated.last_review,
    },
    log: {
      rating,
      stateBefore,
      stateAfter: updated.state,
      dueAfter: updated.due,
      stabilityAfter: updated.stability,
      difficultyAfter: updated.difficulty,
      elapsedDays: log.elapsed_days,
      scheduledDays: updated.scheduled_days,
    },
  }
}
