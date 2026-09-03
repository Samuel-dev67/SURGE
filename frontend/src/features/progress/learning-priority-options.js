import { AlertTriangle, Clock, Sparkles, CalendarClock } from 'lucide-react'

/**
 * Sprint 8-20 — Learning Intelligence. One entry per `type` returned by
 * GET /api/study/learning-priorities (see study-activity-service.js's
 * getLearningPriorities()). Same ACCENT_CLASSES color tokens as
 * study-plans/plan-options.js, kept local here since these are display
 * classes for this feature's own components (recommended-for-you.jsx,
 * learning-priorities-card.jsx) rather than shared elsewhere.
 */
export const LEARNING_PRIORITY_TYPES = {
  weak_topic: { label: 'Weak', icon: AlertTriangle, accent: 'attention' },
  stale_review: { label: 'Overdue', icon: Clock, accent: 'focus' },
  never_studied: { label: 'Not started', icon: Sparkles, accent: 'creative' },
  plan_task_pending: { label: 'Plan task due', icon: CalendarClock, accent: 'energy' },
}

export const ACCENT_CLASSES = {
  focus: 'bg-focus/10 text-focus',
  attention: 'bg-attention/15 text-attention',
  energy: 'bg-energy/10 text-energy',
  creative: 'bg-creative/10 text-creative',
  calm: 'bg-calm/10 text-calm',
}

export function getLearningPriorityConfig(type) {
  return LEARNING_PRIORITY_TYPES[type] || LEARNING_PRIORITY_TYPES.weak_topic
}

/**
 * Sprint 8-21 — Adaptive Study Experience.
 *
 * Turns a GET /api/study/learning-priorities item into a real navigation
 * target through the EXISTING pages/routes only (App.jsx's
 * /materials/:id/smart-study, /quiz, /flashcards) — no new page, no new
 * route. This is the "make recommendations actionable" piece of the
 * sprint: Dashboard/Progress/Material Detail all call this instead of
 * hardcoding a Link to Material Detail for every recommendation type.
 *
 * Mapping, per the sprint brief's per-reason action guidance:
 *   weak_topic         -> Smart Study, "examples" mode (the student is
 *                          demonstrably struggling — worked examples and
 *                          concrete cases, not a first-pass explanation)
 *   never_studied       -> Smart Study, "simple" mode (foundational —
 *                          this is a genuine first pass)
 *   stale_review         -> Smart Study, "step-by-step" mode (closest of
 *                          the four existing explanation modes to a
 *                          retrieval/review-oriented walkthrough; no
 *                          second Smart Study engine, no new mode)
 *   plan_task_pending    -> routed by the task's OWN real task_type
 *                          (see learning-priority.js's taskType field):
 *                            quiz        -> /materials/:id/quiz
 *                            flashcards  -> /materials/:id/flashcards
 *                            smart_study -> /materials/:id/smart-study
 *                            study/review/unrecognized/missing -> Smart
 *                              Study, "step-by-step" mode
 *
 * The `?mode=` query param reuses the exact deep-link convention
 * chat.jsx already established (/chat?subjectId=...&mode=step-by-step)
 * — smart-study.jsx validates it the same way chat.jsx does, so an
 * unrecognized/stale value is silently ignored rather than passed
 * through. See smart-study.jsx's `initialMode` handling.
 *
 * No topic-level target is ever set here — Learning Priorities is
 * material-level data only (see Sprint 8-20's documented "no per-question
 * topic tag" limitation, unchanged this sprint), so there is no real
 * topic to deep-link into; Smart Study's own "Whole material" default
 * covers this correctly without inventing one.
 */
export function getRecommendationAction(rec) {
  if (!rec || !rec.materialId) return { to: '#', label: 'View material' }
  const id = rec.materialId

  if (rec.type === 'plan_task_pending') {
    switch (rec.taskType) {
      case 'quiz':
        return { to: `/materials/${id}/quiz`, label: 'Take the quiz' }
      case 'flashcards':
        return { to: `/materials/${id}/flashcards`, label: 'Review flashcards' }
      case 'smart_study':
        return { to: `/materials/${id}/smart-study`, label: 'Continue Smart Study' }
      default:
        // 'study' | 'review' | unrecognized | missing — the honest
        // review-oriented default, same as stale_review below.
        return { to: `/materials/${id}/smart-study?mode=step-by-step`, label: 'Review now' }
    }
  }

  if (rec.type === 'weak_topic') {
    return { to: `/materials/${id}/smart-study?mode=examples`, label: 'Review with Smart Study' }
  }

  if (rec.type === 'stale_review') {
    return { to: `/materials/${id}/smart-study?mode=step-by-step`, label: 'Review now' }
  }

  if (rec.type === 'never_studied') {
    return { to: `/materials/${id}/smart-study?mode=simple`, label: 'Start studying' }
  }

  // Unrecognized type (forward-compat) — falls back to the page that
  // existed before this sprint, never a broken/guessed link.
  return { to: `/materials/${id}`, label: 'View material' }
}
