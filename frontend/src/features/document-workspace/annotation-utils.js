/**
 * Sprint 8-23: Document Workspace. Pure helper functions — no React, no
 * network — so undo/redo, coordinate math, and serialization can be unit
 * tested in isolation (see frontend/scripts/test-annotation-utils.mjs).
 */

/**
 * Converts a pointer/rect measurement in CSS pixels, relative to the
 * page/section surface it was drawn on, into fractions (0-1) of that
 * surface's width/height. Storing fractions (not pixels) is what makes
 * an annotation's position portable across zoom levels and, on export,
 * across the fixed point-space of a PDF page (see backend
 * export-service.js's drawAnnotation, which expects exactly this shape).
 */
export function toFraction(value, extent) {
  if (!extent) return 0
  return Math.max(0, Math.min(1, value / extent))
}

export function rectToFractionPosition(rect, surfaceWidth, surfaceHeight) {
  return {
    x: toFraction(rect.x, surfaceWidth),
    y: toFraction(rect.y, surfaceHeight),
    width: toFraction(rect.width, surfaceWidth),
    height: toFraction(rect.height, surfaceHeight),
  }
}

export function pointsToFractionPosition(points, surfaceWidth, surfaceHeight) {
  return {
    points: points.map((p) => ({
      x: toFraction(p.x, surfaceWidth),
      y: toFraction(p.y, surfaceHeight),
    })),
  }
}

/** Inverse of rectToFractionPosition — for rendering a stored annotation back onto a surface of a given (possibly zoomed) size. */
export function fractionRectToPixels(position, surfaceWidth, surfaceHeight) {
  return {
    x: (position.x || 0) * surfaceWidth,
    y: (position.y || 0) * surfaceHeight,
    width: (position.width || 0) * surfaceWidth,
    height: (position.height || 0) * surfaceHeight,
  }
}

export function fractionPointsToPixels(position, surfaceWidth, surfaceHeight) {
  return (position.points || []).map((p) => ({
    x: (p.x || 0) * surfaceWidth,
    y: (p.y || 0) * surfaceHeight,
  }))
}

let localIdCounter = 0
/** A locally-unique, obviously-not-a-server-id key for an annotation that hasn't been persisted yet (optimistic local state before the debounced save completes). */
export function nextLocalId() {
  localIdCounter += 1
  return `local-${Date.now()}-${localIdCounter}`
}

export function isLocalId(id) {
  return typeof id === 'string' && id.startsWith('local-')
}

// --- Bounded undo/redo history -------------------------------------
//
// PRD §7: "Undo/Redo — bounded annotation history." Bounded to avoid
// unbounded memory growth over a long annotation session — each entry
// is a full snapshot of the annotations array, which is small (plain
// objects, no binary data), so a shallow cap is enough insurance
// without needing a diff-based history.

export const MAX_HISTORY_LENGTH = 50

export function createHistory(initial) {
  return { past: [], present: initial, future: [] }
}

export function pushHistory(history, next) {
  const past = [...history.past, history.present].slice(-MAX_HISTORY_LENGTH)
  return { past, present: next, future: [] }
}

export function undoHistory(history) {
  if (history.past.length === 0) return history
  const previous = history.past[history.past.length - 1]
  const past = history.past.slice(0, -1)
  return { past, present: previous, future: [history.present, ...history.future].slice(0, MAX_HISTORY_LENGTH) }
}

export function redoHistory(history) {
  if (history.future.length === 0) return history
  const [next, ...rest] = history.future
  return { past: [...history.past, history.present].slice(-MAX_HISTORY_LENGTH), present: next, future: rest }
}

export function canUndo(history) {
  return history.past.length > 0
}

export function canRedo(history) {
  return history.future.length > 0
}

/**
 * A simple RDP-style point-count reducer for freehand strokes — caps how
 * many points a single drawing/marker stroke sends to the server (PRD
 * §21/§26: "batch/debounce... not every coordinate event", "oversized
 * text/coordinates"). Keeps every Nth point rather than a true
 * simplification algorithm — good enough fidelity for a study-margin
 * mark, and trivially cheap.
 */
export const MAX_STROKE_POINTS = 300

export function decimateStroke(points) {
  if (points.length <= MAX_STROKE_POINTS) return points
  const step = points.length / MAX_STROKE_POINTS
  const result = []
  for (let i = 0; i < MAX_STROKE_POINTS; i++) {
    result.push(points[Math.floor(i * step)])
  }
  // Always keep the real final point so a stroke doesn't visibly stop short.
  result[result.length - 1] = points[points.length - 1]
  return result
}
