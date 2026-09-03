// Standalone assertion script for Sprint 8-21's FSRS scheduling logic.
// Mirrors the convention established by test-learning-priority.mjs /
// test-searxng-provider.mjs for verifying pure, network- and
// database-independent logic without a live Supabase/AI connection.
//
// Run: node backend/scripts/test-fsrs-scheduler.mjs
import assert from 'node:assert/strict'
import { initialCardState, scheduleReview, isValidRating, RATING, CARD_STATE } from '../src/services/study/fsrs-scheduler.js'

let passed = 0
function check(name, fn) {
  try {
    fn()
    passed++
    console.log(`  ok - ${name}`)
  } catch (err) {
    console.error(`  FAIL - ${name}`)
    console.error(err)
    process.exitCode = 1
  }
}

console.log('Sprint 8-21 — FSRS scheduler assertions\n')

const NOW = new Date('2026-08-30T00:00:00.000Z')

// 1. New card initialization
check('initialCardState() returns a brand-new card, immediately due, zero history', () => {
  const state = initialCardState(NOW)
  assert.equal(state.state, CARD_STATE.NEW)
  assert.equal(state.reps, 0)
  assert.equal(state.lapses, 0)
  assert.equal(state.stability, 0)
  assert.equal(state.difficulty, 0)
  assert.equal(state.last_review, null)
  assert.ok(new Date(state.due).getTime() <= NOW.getTime())
})

// 2. Valid review ratings
check('isValidRating accepts exactly 1-4 and rejects everything else', () => {
  assert.equal(isValidRating(RATING.AGAIN), true)
  assert.equal(isValidRating(RATING.HARD), true)
  assert.equal(isValidRating(RATING.GOOD), true)
  assert.equal(isValidRating(RATING.EASY), true)
  assert.equal(isValidRating(0), false) // Manual — not an allowed student-facing rating
  assert.equal(isValidRating(5), false)
  assert.equal(isValidRating(2.5), false)
  assert.equal(isValidRating('3'), false)
  assert.equal(isValidRating(null), false)
})

// 9. Invalid rating rejection
check('scheduleReview throws a 400 on an invalid rating', () => {
  const state = initialCardState(NOW)
  assert.throws(() => scheduleReview(state, 99, NOW), (err) => err.status === 400)
  assert.throws(() => scheduleReview(state, 0, NOW), (err) => err.status === 400)
})

// 3. Review state transition (New -> Learning on first review)
check('first review of a New card transitions state and stamps last_review', () => {
  const state = initialCardState(NOW)
  const { card, log } = scheduleReview(state, RATING.GOOD, NOW)
  assert.equal(log.stateBefore, CARD_STATE.NEW)
  assert.notEqual(card.state, CARD_STATE.NEW)
  assert.equal(card.reps, 1)
  assert.equal(new Date(card.last_review).getTime(), NOW.getTime())
})

// 4. Next due calculation
check('a Good review schedules the card strictly in the future', () => {
  const state = initialCardState(NOW)
  const { card } = scheduleReview(state, RATING.GOOD, NOW)
  assert.ok(new Date(card.due).getTime() > NOW.getTime())
})

// 5. Difficulty/state persistence logic
check('scheduleReview returns real difficulty/stability values, not fabricated placeholders', () => {
  const state = initialCardState(NOW)
  const { card } = scheduleReview(state, RATING.GOOD, NOW)
  assert.ok(card.stability > 0)
  assert.ok(card.difficulty > 0)
})

// 6. Multiple reviews over time — Again should shorten/keep-near interval,
// Easy should lengthen it, relative to Good, for the same starting state.
check('rating strength (Again < Good < Easy) produces increasing scheduled intervals', () => {
  const state = initialCardState(NOW)
  const again = scheduleReview(state, RATING.AGAIN, NOW)
  const good = scheduleReview(state, RATING.GOOD, NOW)
  const easy = scheduleReview(state, RATING.EASY, NOW)

  const dueTime = (r) => new Date(r.card.due).getTime()
  assert.ok(dueTime(again) <= dueTime(good), 'Again should not schedule further out than Good')
  assert.ok(dueTime(good) <= dueTime(easy), 'Good should not schedule further out than Easy')
})

// 6b. Multiple sequential reviews accumulate real history rather than
// resetting — reps increments across a realistic review sequence.
check('a sequence of reviews accumulates reps/history across calls', () => {
  let state = initialCardState(NOW)
  let day = NOW

  let result = scheduleReview(state, RATING.GOOD, day)
  assert.equal(result.card.reps, 1)

  day = new Date(day.getTime() + 24 * 60 * 60 * 1000)
  result = scheduleReview(result.card, RATING.GOOD, day)
  assert.equal(result.card.reps, 2)

  day = new Date(day.getTime() + 3 * 24 * 60 * 60 * 1000)
  result = scheduleReview(result.card, RATING.EASY, day)
  assert.equal(result.card.reps, 3)
})

// 7. Due-card determination / 8. Overdue-card determination — these are
// exercised at the query layer (flashcard-review-service.js's
// getDueFlashcards, a `due <= now()` filter) rather than in this pure
// module; scheduleReview()'s job is only to guarantee `due` is a real,
// correctly-computed timestamp, verified above (checks 4 and 6).

// 10 (partial — the rest is DB-integration, covered by ownership checks
// inline in flashcard-review-service.js's getMaterial()/eq(user_id)
// calls, not testable without a live Supabase connection). 11. No
// fabricated historical review data — scheduleReview() never invents a
// review that didn't happen; it only ever computes forward from the
// exact state it's given.
check('scheduleReview is a pure function of its inputs — same inputs, same outputs', () => {
  const state = initialCardState(NOW)
  const a = scheduleReview(state, RATING.GOOD, NOW)
  const b = scheduleReview(state, RATING.GOOD, NOW)
  assert.deepEqual(
    { ...a.card, due: a.card.due.toISOString(), last_review: a.card.last_review.toISOString() },
    { ...b.card, due: b.card.due.toISOString(), last_review: b.card.last_review.toISOString() }
  )
})

// 12. Repeated review updates the existing card rather than creating a
// duplicate — scheduleReview() takes and returns one card's state; it's
// flashcard-review-service.js's UPDATE ... WHERE id = cardId (not an
// INSERT) that guarantees no duplicate row, verified by code inspection
// (reviewFlashcard() uses .update(), never .insert(), on the flashcards
// table) since this sandbox has no live Supabase connection to assert
// against directly.
check('a card reviewed twice keeps a single, monotonically-advancing history (no reset)', () => {
  const state = initialCardState(NOW)
  const first = scheduleReview(state, RATING.HARD, NOW)
  const second = scheduleReview(first.card, RATING.HARD, new Date(NOW.getTime() + 24 * 60 * 60 * 1000))
  assert.equal(second.card.reps, 2)
  assert.ok(second.card.reps > first.card.reps)
})

console.log(`\n${passed} passed`)
