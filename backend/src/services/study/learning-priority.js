/**
 * Sprint 8-20 — Learning Intelligence.
 *
 * This module contains ONLY deterministic, pure computation over data
 * the caller already fetched — no Supabase, no Gemini, no I/O of any
 * kind. That split exists so the actual ranking/scoring logic (the part
 * with real edge cases worth testing — ties, boundaries, missing data)
 * can be unit-tested with plain JS objects in
 * backend/scripts/test-learning-priority.mjs, without a live database.
 * The DB-fetching orchestration lives in study-activity-service.js's
 * getLearningPriorities(), which calls computeLearningPriorities() below.
 *
 * SCOPE, PER THE SPRINT 8-20 BRIEF:
 * This is explicitly NOT question-level topic mastery (this schema has
 * no per-question topic tag — see getWeakMaterials's own doc comment,
 * which this module's weak-material input reuses unchanged) and NOT
 * confidence-aware (no confidence-rating data exists anywhere in this
 * schema). It combines four real, already-collected signals:
 *
 *   1. weak       — real quiz average below a threshold (Sprint 8-13)
 *   2. stale      — real "last activity" timestamp, no activity in a
 *                    while (Sprint 8-13's staleness idea, now scored
 *                    rather than just a binary cutoff)
 *   3. never studied — a real, fully-processed material with zero
 *                    study_activity rows, ever
 *   4. plan task pending — a real study_plan_tasks row, status
 *                    'pending', due today or earlier (Sprint 8-14)
 *
 * A material with none of these signals never appears in the output —
 * nothing here is inferred for a material with no real signal.
 */

/**
 * Scoring weights. Deliberately simple, additive, and documented here
 * rather than buried in the loop below — per the brief's explicit
 * instruction not to invent "arbitrary complicated mathematics just to
 * make the system look AI-powered." Every weight below has a one-line
 * reason. Tune here, not inline.
 */
export const LEARNING_PRIORITY_WEIGHTS = Object.freeze({
  // A material exactly at the weak threshold contributes 0; a material
  // scoring 0% on quizzes (worst case, threshold=70) contributes 70 —
  // scaled 1:1 with "percentage points below threshold" so the score is
  // easy to explain: "20 points weak" literally means "20 points under
  // the passing bar."
  weakScoreScale: 1,

  // Staleness starts contributing once a material crosses staleDays
  // without activity, then grows slowly the longer it's been ignored —
  // capped so a material neglected for a year doesn't dwarf every other
  // signal.
  staleBase: 8,
  stalePerExtraWeek: 3,
  staleCap: 30,

  // A flat, modest score — "you haven't started this" is a real,
  // actionable signal, but shouldn't out-rank a material the student is
  // demonstrably struggling with (weak) or has let slip for a long time
  // (badly stale).
  neverStudied: 12,

  // A flat boost for a material with its own due-or-overdue plan task —
  // this doesn't stand alone as "urgent" on its own scale, it nudges an
  // already-flagged (or newly-flagged) material up because the student
  // already committed to studying it on a schedule.
  planTaskPending: 10,
})

const MS_PER_DAY = 24 * 60 * 60 * 1000

// Sprint 8-21 — human-readable label for a real study_plan_tasks.task_type
// value (migration 0013's check constraint: study/review/quiz/flashcards/
// smart_study). Used only to phrase the plan_task_pending reason more
// specifically when the real value is present; never invented when it
// isn't (see the fallback reason in the loop below).
const TASK_TYPE_LABELS = {
  quiz: 'quiz',
  flashcards: 'flashcards review',
  smart_study: 'Smart Study session',
  study: 'study session',
  review: 'review session',
}

function daysSince(iso, now) {
  const ts = new Date(iso).getTime()
  if (!Number.isFinite(ts)) return null // malformed/missing timestamp — never crash on it, just skip staleness for that row
  return Math.floor((now - ts) / MS_PER_DAY)
}

/**
 * @param {object} params
 * @param {Array<{materialId,materialName,subjectId,subjectName,attempts,averagePercent}>} [params.weakMaterials]
 *   Output of getWeakMaterials() — already filtered to averagePercent < thresholdPercent.
 * @param {Array<{materialId,materialName,subjectId,subjectName,lastActivityAt}>} [params.recentActivity]
 *   Output of getRecentMaterialActivity() — one row per material with ANY
 *   activity, most recent event. Staleness is computed here from
 *   lastActivityAt, not pre-filtered by the caller.
 * @param {Array<{materialId,materialName,subjectId,subjectName}>} [params.neverStudiedMaterials]
 *   Fully-processed materials with zero study_activity rows.
 * @param {Array<{materialId,materialName,subjectId,subjectName}>} [params.pendingTaskMaterials]
 *   Materials with a pending study_plan_tasks row due today or earlier.
 * @param {number} [params.thresholdPercent] Must match whatever produced weakMaterials.
 * @param {number} [params.staleDays]
 * @param {number} [params.limit]
 * @param {number} [params.now] Injectable for deterministic tests; defaults to Date.now().
 * @returns {Array<{materialId,materialName,subjectId,subjectName,priorityScore,type,signals,reason}>}
 */
export function computeLearningPriorities({
  weakMaterials = [],
  recentActivity = [],
  neverStudiedMaterials = [],
  pendingTaskMaterials = [],
  thresholdPercent = 70,
  staleDays = 7,
  limit = 6,
  now = Date.now(),
} = {}) {
  const W = LEARNING_PRIORITY_WEIGHTS
  const byMaterial = new Map()

  function upsert(base) {
    if (!base || !base.materialId) return null // defensive: never let a malformed row throw
    if (!byMaterial.has(base.materialId)) {
      byMaterial.set(base.materialId, {
        materialId: base.materialId,
        materialName: base.materialName || 'Untitled material',
        subjectId: base.subjectId ?? null,
        subjectName: base.subjectName ?? null,
        score: 0,
        signals: [],
        reasons: [],
      })
    }
    return byMaterial.get(base.materialId)
  }

  // 1. Weak — real quiz average below thresholdPercent.
  for (const m of weakMaterials || []) {
    const entry = upsert(m)
    if (!entry || !Number.isFinite(m.averagePercent)) continue
    const weakScore = Math.max(0, thresholdPercent - m.averagePercent) * W.weakScoreScale
    entry.score += weakScore
    entry.signals.push('weak_quiz_performance')
    entry.reasons.push(
      `Quiz average is ${m.averagePercent}% across ${m.attempts ?? 0} attempt${m.attempts === 1 ? '' : 's'}.`
    )
  }

  // 2. Stale — has real activity, but not in >= staleDays.
  for (const item of recentActivity || []) {
    const d = daysSince(item.lastActivityAt, now)
    if (d === null || d < staleDays) continue
    const entry = upsert(item)
    if (!entry) continue
    const extraWeeks = Math.floor((d - staleDays) / 7)
    const staleScore = Math.min(W.staleCap, W.staleBase + extraWeeks * W.stalePerExtraWeek)
    entry.score += staleScore
    entry.signals.push('stale')
    entry.reasons.push(`Last studied ${d} day${d === 1 ? '' : 's'} ago.`)
  }

  // 3. Never studied — zero study_activity rows, ever.
  for (const m of neverStudiedMaterials || []) {
    const entry = upsert(m)
    if (!entry) continue
    entry.score += W.neverStudied
    entry.signals.push('never_studied')
    entry.reasons.push("You haven't studied this yet.")
  }

  // 4. Pending study-plan task, due today or overdue.
  for (const m of pendingTaskMaterials || []) {
    const entry = upsert(m)
    if (!entry) continue
    entry.score += W.planTaskPending
    entry.signals.push('plan_task_pending')
    // taskType is real data straight from the study_plan_tasks row
    // (see getIncompleteTaskMaterialSignals) — only used to phrase a
    // more specific, truthful reason when present; the generic reason
    // below covers any row where it's missing (never inferred).
    const taskLabel = TASK_TYPE_LABELS[m.taskType]
    entry.reasons.push(taskLabel ? `You have a pending ${taskLabel} task for this material.` : 'A study plan task for this is due.')
    // Carried onto the merged entry (not scored) so the caller can route
    // the recommendation to the same activity the student already
    // scheduled, instead of always landing on Material Detail.
    if (m.taskType) entry.taskType = m.taskType
  }

  const ranked = [...byMaterial.values()]
    .map((entry) => ({
      materialId: entry.materialId,
      materialName: entry.materialName,
      subjectId: entry.subjectId,
      subjectName: entry.subjectName,
      priorityScore: Math.round(entry.score),
      // Backward-compatible with Sprint 8-13's WeakTopicsCard, which
      // switches on rec.type === 'weak_topic' vs anything else — see
      // frontend/src/features/progress/components/weak-topics-card.jsx.
      type: primaryType(entry.signals),
      signals: entry.signals,
      reason: entry.reasons.join(' '),
      // Sprint 8-21: only ever set from a real study_plan_tasks.task_type
      // value (see the pending-task loop above) — null for every other
      // signal type/when no pending task contributed. Not a scoring
      // detail, just enough real metadata for the frontend to route the
      // recommendation to the matching existing page without another
      // request.
      taskType: entry.taskType ?? null,
    }))
    // Deterministic ordering, always: score desc, then materialId asc as
    // a stable tiebreaker. materialId is a real, stable UUID (never a
    // timestamp or random value regenerated per call), so two identical
    // inputs always produce the identical output order — required for
    // "recommendation consistency across repeated calls."
    .sort((a, b) => b.priorityScore - a.priorityScore || String(a.materialId).localeCompare(String(b.materialId)))

  return ranked.slice(0, Math.max(0, limit))
}

function primaryType(signals) {
  if (signals.includes('weak_quiz_performance')) return 'weak_topic'
  if (signals.includes('stale')) return 'stale_review'
  if (signals.includes('never_studied')) return 'never_studied'
  return 'plan_task_pending'
}
