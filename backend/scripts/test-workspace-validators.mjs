// Sprint 8-23: Document Workspace — validator assertions. Mirrors the
// convention established by test-fsrs-scheduler.mjs/test-learning-priority.mjs
// for verifying pure, network- and database-independent logic.
//
// Run: node backend/scripts/test-workspace-validators.mjs
import assert from 'node:assert/strict'
import {
  isValidAnnotationType,
  isValidAnnotationPage,
  isValidAnnotationContent,
  isValidAnnotationPosition,
  isValidAnnotationStyle,
  isValidAnnotationPayload,
  isValidChatMaterialId,
  isValidSelectedText,
  ANNOTATION_CONTENT_MAX_LENGTH,
  ANNOTATION_MAX_POSITION_BYTES,
  MAX_SELECTED_TEXT_LENGTH,
} from '../src/utils/validators.js'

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

console.log('Sprint 8-23 — Document Workspace validator assertions\n')

check('isValidAnnotationType accepts exactly the four known types', () => {
  assert.equal(isValidAnnotationType('highlight'), true)
  assert.equal(isValidAnnotationType('marker'), true)
  assert.equal(isValidAnnotationType('textbox'), true)
  assert.equal(isValidAnnotationType('drawing'), true)
  assert.equal(isValidAnnotationType('sticker'), false)
  assert.equal(isValidAnnotationType(''), false)
  assert.equal(isValidAnnotationType(null), false)
  assert.equal(isValidAnnotationType(123), false)
})

check('isValidAnnotationPage rejects zero, negative, non-integer, and absurdly large pages', () => {
  assert.equal(isValidAnnotationPage(1), true)
  assert.equal(isValidAnnotationPage(500), true)
  assert.equal(isValidAnnotationPage(0), false)
  assert.equal(isValidAnnotationPage(-1), false)
  assert.equal(isValidAnnotationPage(1.5), false)
  assert.equal(isValidAnnotationPage(999999), false)
  assert.equal(isValidAnnotationPage('1'), false)
  assert.equal(isValidAnnotationPage(null), false)
})

check('isValidAnnotationContent allows null/undefined and enforces the length cap', () => {
  assert.equal(isValidAnnotationContent(undefined), true)
  assert.equal(isValidAnnotationContent(null), true)
  assert.equal(isValidAnnotationContent('a short note'), true)
  assert.equal(isValidAnnotationContent('a'.repeat(ANNOTATION_CONTENT_MAX_LENGTH)), true)
  assert.equal(isValidAnnotationContent('a'.repeat(ANNOTATION_CONTENT_MAX_LENGTH + 1)), false)
  assert.equal(isValidAnnotationContent(12345), false)
})

check('isValidAnnotationPosition requires a plain object within the byte cap', () => {
  assert.equal(isValidAnnotationPosition({ x: 0.1, y: 0.2, width: 0.3, height: 0.1 }), true)
  assert.equal(isValidAnnotationPosition([]), false) // array, not a plain object
  assert.equal(isValidAnnotationPosition(null), false)
  assert.equal(isValidAnnotationPosition('not an object'), false)
  const hugePoints = { points: Array.from({ length: 5000 }, (_, i) => ({ x: i / 5000, y: i / 5000 })) }
  assert.equal(isValidAnnotationPosition(hugePoints), false)
  assert.ok(JSON.stringify(hugePoints).length > ANNOTATION_MAX_POSITION_BYTES)
})

check('isValidAnnotationStyle allows omission and rejects oversized payloads', () => {
  assert.equal(isValidAnnotationStyle(undefined), true)
  assert.equal(isValidAnnotationStyle(null), true)
  assert.equal(isValidAnnotationStyle({ color: '#FDE68A', opacity: 0.4 }), true)
  assert.equal(isValidAnnotationStyle([]), false)
  assert.equal(isValidAnnotationStyle({ junk: 'x'.repeat(5000) }), false)
})

check('isValidAnnotationPayload requires all fields for a full (non-partial) create', () => {
  assert.equal(
    isValidAnnotationPayload({
      type: 'highlight',
      pageOrSection: 1,
      position: { x: 0, y: 0, width: 0.1, height: 0.1 },
    }),
    true
  )
  assert.equal(isValidAnnotationPayload({ type: 'highlight' }), false) // missing pageOrSection/position
  assert.equal(isValidAnnotationPayload({}), false)
  assert.equal(isValidAnnotationPayload(null), false)
  assert.equal(isValidAnnotationPayload('not an object'), false)
})

check('isValidAnnotationPayload in partial mode only validates fields actually present', () => {
  // A PATCH that only moves an annotation shouldn't need to resend type/page.
  assert.equal(isValidAnnotationPayload({ position: { x: 0.2, y: 0.2, width: 0.1, height: 0.1 } }, { partial: true }), true)
  assert.equal(isValidAnnotationPayload({ content: 'edited note' }, { partial: true }), true)
  // But a present-and-invalid field still fails.
  assert.equal(isValidAnnotationPayload({ type: 'not-a-real-type' }, { partial: true }), false)
  assert.equal(isValidAnnotationPayload({ pageOrSection: -5 }, { partial: true }), false)
})

check('isValidChatMaterialId allows omission (subject-wide chat) and rejects malformed values', () => {
  assert.equal(isValidChatMaterialId(undefined), true)
  assert.equal(isValidChatMaterialId(null), true)
  assert.equal(isValidChatMaterialId('some-material-id'), true)
  assert.equal(isValidChatMaterialId(''), false)
  assert.equal(isValidChatMaterialId('   '), false)
  assert.equal(isValidChatMaterialId(12345), false)
})

check('isValidSelectedText enforces the selection length cap', () => {
  assert.equal(isValidSelectedText(undefined), true)
  assert.equal(isValidSelectedText('a highlighted passage'), true)
  assert.equal(isValidSelectedText('a'.repeat(MAX_SELECTED_TEXT_LENGTH)), true)
  assert.equal(isValidSelectedText('a'.repeat(MAX_SELECTED_TEXT_LENGTH + 1)), false)
})

console.log(`\n${passed} check group(s) passed.`)
if (process.exitCode) {
  console.error('\nSome checks FAILED — see above.')
} else {
  console.log('\nAll checks passed.')
}
