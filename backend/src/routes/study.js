import { Router } from 'express'
import { requireAuth } from '../middleware/require-auth.js'
import {
  logActivityHandler,
  recentActivityHandler,
  activityFeedHandler,
  statsHandler,
  materialActivitySummaryHandler,
  quizAnalyticsHandler,
  flashcardAnalyticsHandler,
  streakHandler,
  weakTopicsHandler,
  recommendationsHandler,
  learningPrioritiesHandler,
} from '../controllers/study-controller.js'

const router = Router()

router.use(requireAuth)

router.post('/activity', logActivityHandler)
router.get('/recent', recentActivityHandler)
router.get('/feed', activityFeedHandler)
router.get('/stats', statsHandler)
router.get('/materials/:materialId/activity-summary', materialActivitySummaryHandler)

// Sprint 8-13 — Progress & Learning Analytics. Read-only, all derived
// from the existing study_activity log — no new table.
router.get('/quiz-analytics', quizAnalyticsHandler)
router.get('/flashcard-analytics', flashcardAnalyticsHandler)
router.get('/streak', streakHandler)
router.get('/weak-topics', weakTopicsHandler)
router.get('/recommendations', recommendationsHandler)

// Sprint 8-20 — Learning Intelligence. Read-only, derived from real
// study_activity + study_plan_tasks data — see study-activity-service.js's
// getLearningPriorities() for the scoring model.
router.get('/learning-priorities', learningPrioritiesHandler)

export default router
