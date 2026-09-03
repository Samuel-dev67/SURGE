// Sprint 8-21 — standalone assertion script for getRecommendationAction(),
// the pure function that turns a learning-priorities item into a real
// existing-route navigation target. Same convention as the backend's
// test-learning-priority.mjs (no test framework, no React render — this
// function has no JSX/hooks, just a plain switch over real fields).
//
// Run from frontend/: node scripts/test-recommendation-action.mjs
import assert from 'node:assert/strict'
import { getRecommendationAction } from '../src/features/progress/learning-priority-options.js'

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

console.log('Sprint 8-21 — recommendation action routing assertions\n')

check('weak_topic routes to Smart Study in examples mode', () => {
  const action = getRecommendationAction({ type: 'weak_topic', materialId: 'm1' })
  assert.equal(action.to, '/materials/m1/smart-study?mode=examples')
})

check('never_studied routes to Smart Study in simple mode', () => {
  const action = getRecommendationAction({ type: 'never_studied', materialId: 'm1' })
  assert.equal(action.to, '/materials/m1/smart-study?mode=simple')
})

check('stale_review routes to Smart Study in step-by-step mode', () => {
  const action = getRecommendationAction({ type: 'stale_review', materialId: 'm1' })
  assert.equal(action.to, '/materials/m1/smart-study?mode=step-by-step')
})

check('plan_task_pending with taskType quiz routes to the Quiz page', () => {
  const action = getRecommendationAction({ type: 'plan_task_pending', materialId: 'm1', taskType: 'quiz' })
  assert.equal(action.to, '/materials/m1/quiz')
})

check('plan_task_pending with taskType flashcards routes to the Flashcards page', () => {
  const action = getRecommendationAction({ type: 'plan_task_pending', materialId: 'm1', taskType: 'flashcards' })
  assert.equal(action.to, '/materials/m1/flashcards')
})

check('plan_task_pending with taskType smart_study routes to Smart Study, no forced mode', () => {
  const action = getRecommendationAction({ type: 'plan_task_pending', materialId: 'm1', taskType: 'smart_study' })
  assert.equal(action.to, '/materials/m1/smart-study')
})

check('plan_task_pending with taskType study routes to Smart Study review mode', () => {
  const action = getRecommendationAction({ type: 'plan_task_pending', materialId: 'm1', taskType: 'study' })
  assert.equal(action.to, '/materials/m1/smart-study?mode=step-by-step')
})

check('plan_task_pending with no taskType degrades to the review-mode default, never throws', () => {
  const action = getRecommendationAction({ type: 'plan_task_pending', materialId: 'm1', taskType: null })
  assert.equal(action.to, '/materials/m1/smart-study?mode=step-by-step')
})

check('plan_task_pending with an unrecognized taskType degrades to the review-mode default', () => {
  const action = getRecommendationAction({ type: 'plan_task_pending', materialId: 'm1', taskType: 'future_type' })
  assert.equal(action.to, '/materials/m1/smart-study?mode=step-by-step')
})

check('an unrecognized top-level type falls back to Material Detail, never a broken link', () => {
  const action = getRecommendationAction({ type: 'some_future_type', materialId: 'm1' })
  assert.equal(action.to, '/materials/m1')
})

check('a malformed/missing rec never throws, falls back to a safe non-route', () => {
  assert.doesNotThrow(() => getRecommendationAction(null))
  assert.doesNotThrow(() => getRecommendationAction({}))
  assert.equal(getRecommendationAction(null).to, '#')
  assert.equal(getRecommendationAction({}).to, '#')
})

console.log(`\n${passed} check(s) passed.`)
if (process.exitCode) {
  console.error('\nSome checks FAILED.')
} else {
  console.log('All checks passed.')
}
