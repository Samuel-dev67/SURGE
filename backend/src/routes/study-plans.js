import { Router } from 'express'
import { requireAuth } from '../middleware/require-auth.js'
import {
  createStudyPlanHandler,
  listStudyPlansHandler,
  getStudyPlanHandler,
  updateStudyPlanStatusHandler,
  deleteStudyPlanHandler,
  regenerateStudyPlanHandler,
  updateTaskStatusHandler,
  todayTasksHandler,
  upcomingTasksHandler,
} from '../controllers/study-plan-controller.js'

/**
 * Sprint 8-14 — Study Planning & Calendar. Mounted at /api/study-plans,
 * a separate route group from the existing /api/study (Sprint 8-7's
 * study_activity log) — a plan is a genuinely different, mutable
 * resource, not another activity-log endpoint. Same requireAuth + real-
 * JWT-user convention as every other route group.
 */
const router = Router()

router.use(requireAuth)

// Fixed-path routes before the ':id' routes below, same ordering
// convention this app already relies on elsewhere (e.g. routes/study.js's
// '/materials/:materialId/activity-summary' vs '/recent').
router.get('/today', todayTasksHandler)
router.get('/upcoming', upcomingTasksHandler)

router.post('/', createStudyPlanHandler)
router.get('/', listStudyPlansHandler)
router.get('/:id', getStudyPlanHandler)
router.patch('/:id/status', updateStudyPlanStatusHandler)
router.post('/:id/regenerate', regenerateStudyPlanHandler)
router.delete('/:id', deleteStudyPlanHandler)
router.patch('/:id/tasks/:taskId', updateTaskStatusHandler)

export default router
