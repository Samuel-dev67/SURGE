import {
  logActivity,
  getRecentMaterialActivity,
  getRecentActivityFeed,
  getStudyStats,
  getMaterialActivitySummary,
  getQuizAnalytics,
  getFlashcardAnalytics,
  getStudyStreak,
  getWeakMaterials,
  getStudyRecommendations,
  getLearningPriorities,
} from '../services/study/study-activity-service.js'
import { getSubject } from '../services/subjects/subjects-service.js'
import { getMaterial } from '../services/materials/materials-service.js'
import { isValidActivityType, isValidActivityScore, isValidActivityItemCount } from '../utils/validators.js'

/**
 * Sprint 8-8 hardening: this handler now verifies ownership of
 * `subjectId`/`materialId` (via the same getSubject/getMaterial 404
 * checks every other material/subject-scoped route already uses) before
 * ever reaching the insert.
 *
 * Sprint 8-7's original version skipped this check on the reasoning that
 * a foreign id would only ever produce a row nobody but the attacker
 * could read back (RLS + explicit user_id scoping on every read still
 * true, and still the deeper protection). But skipping the check left a
 * narrower issue: `study_activity.subject_id`/`material_id` have foreign
 * key constraints, so inserting a real-but-foreign id silently succeeds
 * while a made-up id fails — letting an authenticated user probe whether
 * an arbitrary UUID exists in `subjects`/`study_materials` at all, and
 * letting them attach an activity log entry to a subject/material they
 * don't own. Both are closed by validating ownership up front, same as
 * every other write in this app.
 */
export async function logActivityHandler(req, res, next) {
  try {
    const { subjectId, materialId, activityType, score, scoreTotal, itemCount } = req.body || {}

    if (!isValidActivityType(activityType)) {
      return res.status(400).json({ message: 'activityType is invalid or missing.' })
    }
    if (!isValidActivityScore(score, scoreTotal)) {
      return res.status(400).json({ message: 'score/scoreTotal must be real whole numbers with score <= scoreTotal.' })
    }
    if (!isValidActivityItemCount(itemCount)) {
      return res.status(400).json({ message: 'itemCount must be a whole number between 1 and 100.' })
    }

    if (subjectId) {
      try {
        await getSubject(req.user.id, subjectId)
      } catch {
        return res.status(400).json({ message: 'subjectId is invalid.' })
      }
    }
    if (materialId) {
      try {
        await getMaterial(req.user.id, materialId)
      } catch {
        return res.status(400).json({ message: 'materialId is invalid.' })
      }
    }

    const activity = await logActivity(req.user.id, {
      subjectId: subjectId || null,
      materialId: materialId || null,
      activityType,
      score,
      scoreTotal,
      itemCount,
    })

    res.status(201).json({ activity })
  } catch (err) {
    next(err)
  }
}

export async function recentActivityHandler(req, res, next) {
  try {
    if (req.query.subjectId) {
      try {
        await getSubject(req.user.id, req.query.subjectId)
      } catch {
        return res.status(400).json({ message: 'subjectId is invalid.' })
      }
    }

    const limit = req.query.limit ? Number(req.query.limit) : undefined
    const items = await getRecentMaterialActivity(req.user.id, {
      subjectId: req.query.subjectId || undefined,
      limit: Number.isInteger(limit) && limit > 0 ? limit : 5,
    })
    res.json({ items })
  } catch (err) {
    next(err)
  }
}

/**
 * Sprint 8-9 — GET /api/study/feed. Distinct from GET /api/study/recent
 * (which dedupes to one row per material for "Continue Studying"): this
 * returns the real event-by-event log the Dashboard's "Recent Activity"
 * section renders.
 */
export async function activityFeedHandler(req, res, next) {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : undefined
    const items = await getRecentActivityFeed(req.user.id, {
      limit: Number.isInteger(limit) && limit > 0 ? limit : 8,
    })
    res.json({ items })
  } catch (err) {
    next(err)
  }
}

export async function statsHandler(req, res, next) {
  try {
    const stats = await getStudyStats(req.user.id)
    res.json(stats)
  } catch (err) {
    next(err)
  }
}

export async function materialActivitySummaryHandler(req, res, next) {
  try {
    // 404s the same way every other material-scoped route does for an
    // id that doesn't exist or isn't owned by this user.
    await getMaterial(req.user.id, req.params.materialId)
    const summary = await getMaterialActivitySummary(req.user.id, req.params.materialId)
    res.json({ summary })
  } catch (err) {
    next(err)
  }
}

/**
 * Sprint 8-13 — Progress & Learning Analytics. Same ownership-scoping
 * convention as recentActivityHandler above: an optional ?subjectId= is
 * verified to belong to the authenticated user before being used to
 * filter a query, never trusted as-is.
 */
async function assertOwnsSubjectIfProvided(req, res) {
  if (!req.query.subjectId) return true
  try {
    await getSubject(req.user.id, req.query.subjectId)
    return true
  } catch {
    res.status(400).json({ message: 'subjectId is invalid.' })
    return false
  }
}

export async function quizAnalyticsHandler(req, res, next) {
  try {
    if (!(await assertOwnsSubjectIfProvided(req, res))) return
    const analytics = await getQuizAnalytics(req.user.id, { subjectId: req.query.subjectId || undefined })
    res.json(analytics)
  } catch (err) {
    next(err)
  }
}

export async function flashcardAnalyticsHandler(req, res, next) {
  try {
    if (!(await assertOwnsSubjectIfProvided(req, res))) return
    const analytics = await getFlashcardAnalytics(req.user.id, { subjectId: req.query.subjectId || undefined })
    res.json(analytics)
  } catch (err) {
    next(err)
  }
}

export async function streakHandler(req, res, next) {
  try {
    const streak = await getStudyStreak(req.user.id)
    res.json(streak)
  } catch (err) {
    next(err)
  }
}

export async function weakTopicsHandler(req, res, next) {
  try {
    if (!(await assertOwnsSubjectIfProvided(req, res))) return
    const limit = req.query.limit ? Number(req.query.limit) : undefined
    const items = await getWeakMaterials(req.user.id, {
      subjectId: req.query.subjectId || undefined,
      limit: Number.isInteger(limit) && limit > 0 ? limit : 5,
    })
    res.json({ items })
  } catch (err) {
    next(err)
  }
}

export async function recommendationsHandler(req, res, next) {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : undefined
    const items = await getStudyRecommendations(req.user.id, {
      limit: Number.isInteger(limit) && limit > 0 ? limit : 5,
    })
    res.json({ items })
  } catch (err) {
    next(err)
  }
}

/**
 * Sprint 8-20 — Learning Intelligence. Same ownership-scoping convention
 * as every other handler on this file: an optional ?subjectId= is
 * verified via assertOwnsSubjectIfProvided before it ever reaches a
 * query, and an optional ?materialId= is verified via the same
 * getMaterial() 404-on-foreign-id check every material-scoped route in
 * this app already uses (materialActivitySummaryHandler above is the
 * direct precedent). Neither id is ever trusted as-is from the client.
 */
export async function learningPrioritiesHandler(req, res, next) {
  try {
    if (!(await assertOwnsSubjectIfProvided(req, res))) return

    if (req.query.materialId) {
      try {
        await getMaterial(req.user.id, req.query.materialId)
      } catch {
        return res.status(400).json({ message: 'materialId is invalid.' })
      }
    }

    const limit = req.query.limit ? Number(req.query.limit) : undefined
    const result = await getLearningPriorities(req.user.id, {
      subjectId: req.query.subjectId || undefined,
      materialId: req.query.materialId || undefined,
      limit: Number.isInteger(limit) && limit > 0 ? limit : 6,
    })
    res.json(result)
  } catch (err) {
    next(err)
  }
}
