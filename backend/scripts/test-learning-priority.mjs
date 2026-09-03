// Standalone assertion script for Sprint 8-20's Learning Intelligence
// scoring/ranking logic. Mirrors the convention established by
// test-searxng-provider.mjs (SPRINT_HISTORY.md Sprint 8-16 entry) for
// verifying pure, network- and database-independent logic.
//
// Run: node backend/scripts/test-learning-priority.mjs
import assert from 'node:assert/strict'
import { computeLearningPriorities, LEARNING_PRIORITY_WEIGHTS } from '../src/services/study/learning-priority.js'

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

console.log('Sprint 8-20 — learning priority scoring assertions\n')

const NOW = new Date('2026-08-29T00:00:00.000Z').getTime() // fixed "now" for deterministic day-math

function material(id, extra = {}) {
  return { materialId: id, materialName: `Material ${id}`, subjectId: 'sub-1', subjectName: 'Subject 1', ...extra }
}

// 1. No activity at all — every input list empty.
check('no activity -> empty result, never throws', () => {
  const result = computeLearningPriorities({ now: NOW })
  assert.deepEqual(result, [])
})

// 2. A never-studied material appears with the right type.
check('never-studied material is flagged with type never_studied', () => {
  const result = computeLearningPriorities({
    neverStudiedMaterials: [material('m1')],
    now: NOW,
  })
  assert.equal(result.length, 1)
  assert.equal(result[0].type, 'never_studied')
  assert.equal(result[0].priorityScore, LEARNING_PRIORITY_WEIGHTS.neverStudied)
})

// 3. A weak material (quiz average below threshold) is scored and typed correctly.
check('weak material scores thresholdPercent - averagePercent', () => {
  const result = computeLearningPriorities({
    weakMaterials: [material('m1', { attempts: 3, averagePercent: 62 })],
    thresholdPercent: 70,
    now: NOW,
  })
  assert.equal(result.length, 1)
  assert.equal(result[0].type, 'weak_topic')
  assert.equal(result[0].priorityScore, 8) // 70 - 62
  assert.match(result[0].reason, /62%/)
})

// 4. A stale material (activity exists, but old) is flagged as stale.
check('stale material (10 days, staleDays=7) is flagged with type stale_review', () => {
  const tenDaysAgo = new Date(NOW - 10 * 24 * 60 * 60 * 1000).toISOString()
  const result = computeLearningPriorities({
    recentActivity: [material('m1', { lastActivityAt: tenDaysAgo })],
    staleDays: 7,
    now: NOW,
  })
  assert.equal(result.length, 1)
  assert.equal(result[0].type, 'stale_review')
  // 10 days: extraWeeks = floor((10-7)/7) = 0 -> base only
  assert.equal(result[0].priorityScore, LEARNING_PRIORITY_WEIGHTS.staleBase)
})

// 5. A recently-studied material (activity within staleDays) is NOT flagged — no false positive.
check('recently studied material (2 days ago) is not flagged stale', () => {
  const twoDaysAgo = new Date(NOW - 2 * 24 * 60 * 60 * 1000).toISOString()
  const result = computeLearningPriorities({
    recentActivity: [material('m1', { lastActivityAt: twoDaysAgo })],
    staleDays: 7,
    now: NOW,
  })
  assert.deepEqual(result, [])
})

// 6. A material with a quiz average AT/ABOVE threshold is simply absent from
// weakMaterials in real usage (getWeakMaterials filters it), and if it were
// ever passed in anyway, contributes zero score rather than a negative one.
check('quiz average at threshold contributes zero weak score, never negative', () => {
  const result = computeLearningPriorities({
    weakMaterials: [material('m1', { attempts: 1, averagePercent: 70 })],
    thresholdPercent: 70,
    now: NOW,
  })
  assert.equal(result.length, 1)
  assert.equal(result[0].priorityScore, 0)
})

// 7. Multiple materials -> multiple entries, sorted by score descending.
check('multiple materials sort by priorityScore descending', () => {
  const result = computeLearningPriorities({
    weakMaterials: [
      material('m-low', { attempts: 1, averagePercent: 65 }), // score 5
      material('m-high', { attempts: 1, averagePercent: 20 }), // score 50
    ],
    thresholdPercent: 70,
    now: NOW,
  })
  assert.deepEqual(
    result.map((r) => r.materialId),
    ['m-high', 'm-low']
  )
})

// 8. Tied priority scores break deterministically by materialId, not insertion order.
check('tied scores break by materialId ascending', () => {
  const result = computeLearningPriorities({
    neverStudiedMaterials: [material('m-zzz'), material('m-aaa')],
    now: NOW,
  })
  assert.deepEqual(
    result.map((r) => r.materialId),
    ['m-aaa', 'm-zzz']
  )
})

// 9. Missing/partial activity data (malformed timestamp) is skipped, not thrown.
check('malformed lastActivityAt is skipped without throwing', () => {
  const result = computeLearningPriorities({
    recentActivity: [material('m1', { lastActivityAt: 'not-a-date' })],
    now: NOW,
  })
  assert.deepEqual(result, [])
})

// 9b. A row with no materialId is skipped without throwing.
check('row with missing materialId is skipped without throwing', () => {
  const result = computeLearningPriorities({
    weakMaterials: [{ materialName: 'no id', averagePercent: 10 }],
    now: NOW,
  })
  assert.deepEqual(result, [])
})

// 10. Invalid/empty input — calling with no arguments at all.
check('calling with no arguments returns empty array, never throws', () => {
  assert.deepEqual(computeLearningPriorities(), [])
})

// 11 / 12. Unauthorized access / ownership isolation are enforced at the
// HTTP layer (learningPrioritiesHandler's assertOwnsSubjectIfProvided +
// getMaterial() 404-on-foreign-id check, same pattern as every other
// handler in study-controller.js) and at the query layer (every DB call
// in getLearningPriorities() is scoped by .eq('user_id', userId)) — not
// re-tested here since this script exercises the pure function only, not
// the network layer. See study-controller.js's own doc comments.

// 13. Empty recommendation result across ALL four signal sources at once.
check('all four signal sources empty -> empty result', () => {
  const result = computeLearningPriorities({
    weakMaterials: [],
    recentActivity: [],
    neverStudiedMaterials: [],
    pendingTaskMaterials: [],
    now: NOW,
  })
  assert.deepEqual(result, [])
})

// 14 / 15. Deterministic ordering + consistency across repeated calls with
// identical input.
check('identical input produces identical output on repeated calls', () => {
  const input = {
    weakMaterials: [material('m1', { attempts: 2, averagePercent: 50 })],
    recentActivity: [material('m2', { lastActivityAt: new Date(NOW - 30 * 24 * 60 * 60 * 1000).toISOString() })],
    neverStudiedMaterials: [material('m3')],
    pendingTaskMaterials: [material('m1')], // m1 gets a second signal, still one entry
    now: NOW,
  }
  const first = computeLearningPriorities(input)
  const second = computeLearningPriorities(input)
  assert.deepEqual(first, second)
  // m1 has both weak_quiz_performance and plan_task_pending signals merged
  // into one entry, not two.
  const m1 = first.find((r) => r.materialId === 'm1')
  assert.deepEqual(m1.signals, ['weak_quiz_performance', 'plan_task_pending'])
})

// Boundary: just above vs. just below the stale threshold.
check('boundary: staleDays-1 is not stale, staleDays is stale', () => {
  const justBelow = new Date(NOW - 6 * 24 * 60 * 60 * 1000).toISOString() // 6 days, staleDays=7
  const justAt = new Date(NOW - 7 * 24 * 60 * 60 * 1000).toISOString() // 7 days
  const result = computeLearningPriorities({
    recentActivity: [material('below', { lastActivityAt: justBelow }), material('at', { lastActivityAt: justAt })],
    staleDays: 7,
    now: NOW,
  })
  assert.deepEqual(
    result.map((r) => r.materialId),
    ['at']
  )
})

// Boundary: staleness score is capped, doesn't grow unbounded.
check('staleness score is capped at staleCap for a very old material', () => {
  const yearAgo = new Date(NOW - 365 * 24 * 60 * 60 * 1000).toISOString()
  const result = computeLearningPriorities({
    recentActivity: [material('m1', { lastActivityAt: yearAgo })],
    staleDays: 7,
    now: NOW,
  })
  assert.equal(result[0].priorityScore, LEARNING_PRIORITY_WEIGHTS.staleCap)
})

// Same recency, different quiz performance -> the weaker material ranks higher.
check('same staleness, worse quiz performance ranks higher', () => {
  const tenDaysAgo = new Date(NOW - 10 * 24 * 60 * 60 * 1000).toISOString()
  const result = computeLearningPriorities({
    weakMaterials: [
      material('m-mild', { attempts: 1, averagePercent: 65 }),
      material('m-severe', { attempts: 1, averagePercent: 30 }),
    ],
    recentActivity: [
      material('m-mild', { lastActivityAt: tenDaysAgo }),
      material('m-severe', { lastActivityAt: tenDaysAgo }),
    ],
    thresholdPercent: 70,
    staleDays: 7,
    now: NOW,
  })
  assert.deepEqual(
    result.map((r) => r.materialId),
    ['m-severe', 'm-mild']
  )
})

// limit is respected after scoring/sorting, not before.
check('limit slices the final ranked list, not the raw candidate pool', () => {
  const result = computeLearningPriorities({
    neverStudiedMaterials: [material('m1'), material('m2'), material('m3')],
    limit: 2,
    now: NOW,
  })
  assert.equal(result.length, 2)
})

// --- Sprint 8-21 — Adaptive Study additions -------------------------------
// taskType is real data straight from a study_plan_tasks row (see
// getIncompleteTaskMaterialSignals) — these assertions cover it being
// threaded through into the ranked output and used to phrase the reason,
// without breaking the plain fallback when it's absent.

check('plan task with a real taskType is carried onto the ranked item and phrases the reason', () => {
  const result = computeLearningPriorities({
    pendingTaskMaterials: [material('m1', { taskType: 'quiz' })],
    now: NOW,
  })
  assert.equal(result.length, 1)
  assert.equal(result[0].type, 'plan_task_pending')
  assert.equal(result[0].taskType, 'quiz')
  assert.match(result[0].reason, /pending quiz task/)
})

check('plan task with no taskType falls back to the generic reason and taskType null', () => {
  const result = computeLearningPriorities({
    pendingTaskMaterials: [material('m1')],
    now: NOW,
  })
  assert.equal(result.length, 1)
  assert.equal(result[0].taskType, null)
  assert.equal(result[0].reason, 'A study plan task for this is due.')
})

check('taskType is null for signal types other than plan_task_pending', () => {
  const result = computeLearningPriorities({
    neverStudiedMaterials: [material('m1')],
    now: NOW,
  })
  assert.equal(result[0].taskType, null)
})

check('an unrecognized taskType value degrades to the generic reason, never invented text', () => {
  const result = computeLearningPriorities({
    pendingTaskMaterials: [material('m1', { taskType: 'some_future_task_type' })],
    now: NOW,
  })
  assert.equal(result[0].reason, 'A study plan task for this is due.')
  // Still carried through as-is — the frontend's own fallback (an
  // unrecognized type routes to Material Detail) handles this, not a
  // fabricated label here.
  assert.equal(result[0].taskType, 'some_future_task_type')
})

console.log(`\n${passed} check(s) passed.`)
if (process.exitCode) {
  console.error('\nSome checks FAILED.')
} else {
  console.log('All checks passed.')
}
