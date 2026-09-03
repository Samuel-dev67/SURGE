// Sprint 8-23: Document Workspace — annotated-copy export assertions,
// covering only the pure helper functions (__private__ export) that
// don't require a live Supabase/Storage connection or an actual PDF
// file. The full exportAnnotatedCopy() flow (storage download/upload,
// study_materials insert, reused processing pipeline) is NOT covered
// here — see this sprint's final report's "Tests Blocked" section for
// why (requires live Supabase credentials, not available in this
// environment).
//
// Run: node backend/scripts/test-export-service.mjs
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
import { __private__ } from '../src/services/workspace/export-service.js'

const { hexToRgb01, clampUnit, drawAnnotation } = __private__

let passed = 0
async function check(name, fn) {
  try {
    await fn()
    passed++
    console.log(`  ok - ${name}`)
  } catch (err) {
    console.error(`  FAIL - ${name}`)
    console.error(err)
    process.exitCode = 1
  }
}

console.log('Sprint 8-23 — Export-service pure helper assertions\n')

await check('clampUnit clamps to [0, 1] and tolerates non-numeric input', () => {
  assert.equal(clampUnit(0.5), 0.5)
  assert.equal(clampUnit(-1), 0)
  assert.equal(clampUnit(2), 1)
  assert.equal(clampUnit(NaN), 0)
  assert.equal(clampUnit(undefined), 0)
  assert.equal(clampUnit('0.5'), 0) // client-supplied strings are never trusted as numbers
})

await check('hexToRgb01 parses a valid 6-digit hex into 0-1 channel fractions', () => {
  const white = hexToRgb01('#FFFFFF')
  assert.equal(white.r, 1)
  assert.equal(white.g, 1)
  assert.equal(white.b, 1)

  const black = hexToRgb01('#000000')
  assert.equal(black.r, 0)
  assert.equal(black.g, 0)
  assert.equal(black.b, 0)

  const orange = hexToRgb01('#F97316')
  assert.ok(Math.abs(orange.r - 0xf9 / 255) < 1e-9)
  assert.ok(Math.abs(orange.g - 0x73 / 255) < 1e-9)
  assert.ok(Math.abs(orange.b - 0x16 / 255) < 1e-9)
})

await check('hexToRgb01 falls back to a default color for malformed/malicious input rather than throwing', () => {
  const fallback = hexToRgb01('not-a-color')
  assert.equal(typeof fallback.r, 'number')
  assert.deepEqual(hexToRgb01('#GGGGGG'), fallback)
  assert.deepEqual(hexToRgb01(''), fallback)
  assert.deepEqual(hexToRgb01(null), fallback)
  assert.deepEqual(hexToRgb01('javascript:alert(1)'), fallback)
})

await check('drawAnnotation draws a highlight/textbox/marker onto a real in-memory PDF page without throwing', async () => {
  const doc = await PDFDocument.create()
  const page = doc.addPage([600, 800])

  // Fractional (0-1) positions, exactly the shape the frontend sends
  // (see annotation-utils.js's rectToFractionPosition) and exactly what
  // migration 0019's workspace_annotations.position column stores.
  drawAnnotation(page, {
    type: 'highlight',
    position: { x: 0.1, y: 0.1, width: 0.3, height: 0.05 },
    style: { color: '#FDE68A', opacity: 0.4 },
  })
  drawAnnotation(page, {
    type: 'textbox',
    position: { x: 0.5, y: 0.5, width: 0.2, height: 0.1 },
    content: 'A margin note',
    style: { color: '#5B6EF5' },
  })
  drawAnnotation(page, {
    type: 'marker',
    position: {
      points: [
        { x: 0.2, y: 0.2 },
        { x: 0.25, y: 0.22 },
        { x: 0.3, y: 0.25 },
      ],
    },
    style: { color: '#F97316', strokeWidth: 4 },
  })

  const bytes = await doc.save()
  assert.ok(bytes.byteLength > 0)

  // Re-parses without throwing — confirms the annotated output is a
  // structurally valid PDF, not merely "didn't crash while drawing."
  const reloaded = await PDFDocument.load(bytes)
  assert.equal(reloaded.getPageCount(), 1)
})

await check('drawAnnotation silently no-ops on a marker/drawing with fewer than 2 points, rather than throwing', async () => {
  const doc = await PDFDocument.create()
  const page = doc.addPage([600, 800])
  drawAnnotation(page, { type: 'marker', position: { points: [{ x: 0.1, y: 0.1 }] } })
  drawAnnotation(page, { type: 'marker', position: { points: [] } })
  drawAnnotation(page, { type: 'drawing', position: {} })
  // No assertion beyond "did not throw" — this exercises export-service's
  // documented behavior that one malformed/edge-case annotation must
  // never abort the surrounding export loop.
})

await check('drawAnnotation clamps out-of-range fractional positions instead of drawing off-page or throwing', async () => {
  const doc = await PDFDocument.create()
  const page = doc.addPage([600, 800])
  drawAnnotation(page, {
    type: 'highlight',
    position: { x: -5, y: 999, width: 50, height: -3 }, // deliberately malformed/out-of-range client input
  })
  const bytes = await doc.save()
  assert.ok(bytes.byteLength > 0)
})

console.log(`\n${passed} check group(s) passed.`)
if (process.exitCode) {
  console.error('\nSome checks FAILED — see above.')
} else {
  console.log('\nAll checks passed.')
}
