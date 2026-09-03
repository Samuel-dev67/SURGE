import * as studyPlanService from '../services/study/study-plan-service.js'
import {
  isValidPlanTitle,
  isValidPlanDateRange,
  isValidAvailableDays,
  isValidMinutesPerDay,
  isValidPlanSelection,
  isValidPlanStatus,
  isValidPlanTaskStatus,
  isValidDateString,
} from '../utils/validators.js'

/**
 * Sprint 8-14 — Study Planning & Calendar. Same conventions as every
 * other controller in this app: validate the request shape here (clean
 * 400s), let the service layer enforce ownership (clean 404s for a
 * missing/foreign plan/task), and never derive the user from anything
 * but the verified JWT (`req.user.id`).
 */

export async function createStudyPlanHandler(req, res, next) {
  try {
    const { title, startDate, targetDate, availableDays, minutesPerDay, subjectIds, materialIds } = req.body || {}

    if (!isValidPlanTitle(title)) {
      return res.status(400).json({ message: 'title is required (1-150 characters).' })
    }
    if (!isValidPlanDateRange(startDate, targetDate)) {
      return res.status(400).json({ message: 'startDate/targetDate must be valid dates, and targetDate cannot be before startDate.' })
    }
    if (!isValidAvailableDays(availableDays)) {
      return res.status(400).json({ message: 'availableDays must be a non-empty list of distinct weekdays (0-6).' })
    }
    if (!isValidMinutesPerDay(minutesPerDay)) {
      return res.status(400).json({ message: 'minutesPerDay must be a whole number between 5 and 480.' })
    }
    if (!isValidPlanSelection(subjectIds, materialIds)) {
      return res.status(400).json({ message: 'Select at least one subject or material (and no more than 40 total).' })
    }

    const plan = await studyPlanService.createStudyPlan(req.user.id, {
      title,
      startDate,
      targetDate,
      availableDays,
      minutesPerDay,
      subjectIds: subjectIds || [],
      materialIds: materialIds || [],
    })

    res.status(201).json({ plan })
  } catch (err) {
    next(err)
  }
}

export async function listStudyPlansHandler(req, res, next) {
  try {
    const plans = await studyPlanService.listStudyPlans(req.user.id)
    res.json({ plans })
  } catch (err) {
    next(err)
  }
}

export async function getStudyPlanHandler(req, res, next) {
  try {
    const plan = await studyPlanService.getStudyPlan(req.user.id, req.params.id)
    res.json({ plan })
  } catch (err) {
    next(err)
  }
}

export async function updateStudyPlanStatusHandler(req, res, next) {
  try {
    const { status } = req.body || {}
    if (!isValidPlanStatus(status)) {
      return res.status(400).json({ message: 'status must be one of active, completed, archived.' })
    }
    const plan = await studyPlanService.updatePlanStatus(req.user.id, req.params.id, status)
    res.json({ plan })
  } catch (err) {
    next(err)
  }
}

export async function deleteStudyPlanHandler(req, res, next) {
  try {
    await studyPlanService.deleteStudyPlan(req.user.id, req.params.id)
    res.status(204).end()
  } catch (err) {
    next(err)
  }
}

export async function regenerateStudyPlanHandler(req, res, next) {
  try {
    const { startDate, targetDate, availableDays, minutesPerDay } = req.body || {}
    const overrides = {}

    if (startDate !== undefined || targetDate !== undefined) {
      if (startDate !== undefined && !isValidDateString(startDate)) {
        return res.status(400).json({ message: 'startDate must be a valid date.' })
      }
      if (targetDate !== undefined && !isValidDateString(targetDate)) {
        return res.status(400).json({ message: 'targetDate must be a valid date.' })
      }
      // If only one of the pair is being changed, the other is left as the
      // plan's current value — the database's own target_date >= start_date
      // check constraint is the backstop for that combination, the same
      // way every other cross-field invariant in this schema is enforced
      // at both layers.
      if (startDate !== undefined && targetDate !== undefined && !isValidPlanDateRange(startDate, targetDate)) {
        return res.status(400).json({ message: 'targetDate cannot be before startDate.' })
      }
      if (startDate !== undefined) overrides.startDate = startDate
      if (targetDate !== undefined) overrides.targetDate = targetDate
    }
    if (availableDays !== undefined) {
      if (!isValidAvailableDays(availableDays)) {
        return res.status(400).json({ message: 'availableDays must be a non-empty list of distinct weekdays (0-6).' })
      }
      overrides.availableDays = availableDays
    }
    if (minutesPerDay !== undefined) {
      if (!isValidMinutesPerDay(minutesPerDay)) {
        return res.status(400).json({ message: 'minutesPerDay must be a whole number between 5 and 480.' })
      }
      overrides.minutesPerDay = minutesPerDay
    }

    const plan = await studyPlanService.regenerateStudyPlan(req.user.id, req.params.id, overrides)
    res.json({ plan })
  } catch (err) {
    next(err)
  }
}

export async function updateTaskStatusHandler(req, res, next) {
  try {
    const { status } = req.body || {}
    if (!isValidPlanTaskStatus(status)) {
      return res.status(400).json({ message: 'status must be one of pending, completed, skipped.' })
    }
    const task = await studyPlanService.updateTaskStatus(req.user.id, req.params.id, req.params.taskId, status)
    res.json({ task })
  } catch (err) {
    next(err)
  }
}

export async function todayTasksHandler(req, res, next) {
  try {
    const items = await studyPlanService.getTodayTasks(req.user.id)
    res.json({ items })
  } catch (err) {
    next(err)
  }
}

export async function upcomingTasksHandler(req, res, next) {
  try {
    const days = req.query.days ? Number(req.query.days) : undefined
    const items = await studyPlanService.getUpcomingTasks(req.user.id, {
      days: Number.isInteger(days) && days > 0 ? days : 7,
    })
    res.json({ items })
  } catch (err) {
    next(err)
  }
}
