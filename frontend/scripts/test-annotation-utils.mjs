// Sprint 8-23 — standalone assertion script for annotation-utils.js's
// pure functions (coordinate math, bounded undo/redo history, stroke
// decimation). Same convention as test-recommendation-action.mjs — no
// test framework, no React render, since none of these functions touch
// JSX/hooks.
//
// Run from frontend/: node scripts/test-annotation-utils.mjs
import assert from 'node:assert/strict'
import {
  toFraction,
  rectToFractionPosition,
  fractionRectToPixels,
  createHistory,
  pushHistory,
  undoHistory,
  redoHistory,
  canUndo,
  canRedo,
  MAX_HISTORY_LENGTH,
  nextLocalId,
  isLocalId,
  decimateStroke,
  MAX_STROKE_POINTS,
} from '../src/features/document-workspace/annotation-utils.js'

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

console.log('Sprint 8-23 — annotation-utils assertions\n')

check('toFraction clamps to [0, 1] and handles a zero extent without dividing by zero', () => {
  assert.equal(toFraction(50, 100), 0.5)
  assert.equal(toFraction(-10, 100), 0)
  assert.equal(toFraction(150, 100), 1)
  assert.equal(toFraction(50, 0), 0)
})

check('rectToFractionPosition/fractionRectToPixels round-trip a rectangle', () => {
  const pos = rectToFractionPosition({ x: 100, y: 50, width: 200, height: 40 }, 400, 800)
  assert.equal(pos.x, 0.25)
  assert.equal(pos.y, 0.0625)
  assert.equal(pos.width, 0.5)
  assert.equal(pos.height, 0.05)

  const px = fractionRectToPixels(pos, 400, 800)
  assert.equal(px.x, 100)
  assert.equal(px.y, 50)
  assert.equal(px.width, 200)
  assert.equal(px.height, 40)
})

check('createHistory/pushHistory/undoHistory/redoHistory behave like a standard undo stack', () => {
  let h = createHistory([])
  assert.equal(canUndo(h), false)
  assert.equal(canRedo(h), false)

  h = pushHistory(h, ['a'])
  h = pushHistory(h, ['a', 'b'])
  assert.deepEqual(h.present, ['a', 'b'])
  assert.equal(canUndo(h), true)

  h = undoHistory(h)
  assert.deepEqual(h.present, ['a'])
  assert.equal(canRedo(h), true)

  h = undoHistory(h)
  assert.deepEqual(h.present, [])
  assert.equal(canUndo(h), false) // fully undone back to the initial empty state

  h = redoHistory(h)
  h = redoHistory(h)
  assert.deepEqual(h.present, ['a', 'b'])
  assert.equal(canRedo(h), false)
})

check('pushHistory after an undo discards the redo branch (standard undo/redo semantics)', () => {
  let h = createHistory([])
  h = pushHistory(h, ['a'])
  h = pushHistory(h, ['a', 'b'])
  h = undoHistory(h) // present = ['a'], future = [['a','b']]
  assert.equal(canRedo(h), true)

  h = pushHistory(h, ['a', 'c']) // a genuinely new edit branches away from 'b'
  assert.equal(canRedo(h), false)
  assert.deepEqual(h.present, ['a', 'c'])
})

check('history is bounded to MAX_HISTORY_LENGTH past entries', () => {
  let h = createHistory([])
  for (let i = 0; i < MAX_HISTORY_LENGTH + 20; i++) {
    h = pushHistory(h, [i])
  }
  assert.ok(h.past.length <= MAX_HISTORY_LENGTH)
})

check('nextLocalId produces unique, recognizably-local ids', () => {
  const a = nextLocalId()
  const b = nextLocalId()
  assert.notEqual(a, b)
  assert.equal(isLocalId(a), true)
  assert.equal(isLocalId('a-real-server-uuid'), false)
  assert.equal(isLocalId(undefined), false)
})

check('decimateStroke leaves short strokes untouched and caps long ones at MAX_STROKE_POINTS, preserving the endpoint', () => {
  const short = Array.from({ length: 10 }, (_, i) => ({ x: i, y: i }))
  assert.equal(decimateStroke(short).length, 10)

  const long = Array.from({ length: 5000 }, (_, i) => ({ x: i, y: i }))
  const decimated = decimateStroke(long)
  assert.equal(decimated.length, MAX_STROKE_POINTS)
  assert.deepEqual(decimated[decimated.length - 1], long[long.length - 1])
})

console.log(`\n${passed} check group(s) passed.`)
if (process.exitCode) {
  console.error('\nSome checks FAILED — see above.')
} else {
  console.log('\nAll checks passed.')
}
