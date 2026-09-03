/**
 * Sprint 8-14 — Study Planning & Calendar.
 *
 * Deterministic schedule generation. Per the sprint brief: "DO NOT use
 * Gemini for schedule generation" and "do not claim the schedule is 'AI
 * optimized' if it is deterministic." Nothing in this file calls Gemini,
 * and nothing in the frontend copy that renders its output should either
 * — see pages/study-plan-detail.jsx.
 *
 * This module only distributes an already-ordered list of study "units"
 * (one per selected material) across the plan's available calendar days.
 * Ordering units by real weakness/recency data (Sprint 8-13's
 * getWeakMaterials/getRecentMaterialActivity) happens in
 * study-plan-service.js, one layer up — this file just does the
 * mechanical, explainable part: given N units and M available minutes-
 * slots, produce a schedule.
 *
 * The algorithm in one sentence: every selected material gets a "study"
 * task first (phase 1), materials flagged weak get an extra "review" task
 * next (phase 2), then every material gets one alternating quiz/flashcards
 * practice task (phase 3), and if time still remains, a "smart_study" pass
 * (phase 4) — tasks are filled into available days in that phase order,
 * so if the available time between start and target date is too tight to
 * fit everything, the schedule honestly covers fewer materials/passes
 * rather than silently cramming or inventing extra time.
 */

export const ESTIMATED_MINUTES_PER_TASK = 20 // a documented, deterministic assumption — not measured, not AI-estimated

/**
 * @param {string} startDate 'YYYY-MM-DD'
 * @param {string} targetDate 'YYYY-MM-DD'
 * @param {number[]} availableDays 0 (Sun) - 6 (Sat)
 * @returns {string[]} eligible 'YYYY-MM-DD' dates, inclusive, in order
 */
export function getEligibleDates(startDate, targetDate, availableDays) {
  const days = new Set(availableDays)
  const dates = []
  const cursor = new Date(`${startDate}T00:00:00Z`)
  const end = new Date(`${targetDate}T00:00:00Z`)

  while (cursor.getTime() <= end.getTime()) {
    if (days.has(cursor.getUTCDay())) {
      dates.push(cursor.toISOString().slice(0, 10))
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }

  return dates
}

/**
 * @param {object} params
 * @param {string[]} params.eligibleDates from getEligibleDates() above
 * @param {number} params.minutesPerDay
 * @param {Array<{ materialId: string, subjectId: string|null, weak: boolean }>} params.units
 *   already ordered by priority (most urgent first) by the caller
 * @returns {{ tasks: Array<{ scheduledDate: string, materialId: string, subjectId: string|null, taskType: string }>,
 *             meta: { estimatedMinutesPerTask, tasksPerDay, totalSlots, totalTasksScheduled, unitsCount, unitsFullyCovered, trimmed: boolean } }}
 */
export function buildSchedule({ eligibleDates, minutesPerDay, units }) {
  const tasksPerDay = Math.max(1, Math.floor(minutesPerDay / ESTIMATED_MINUTES_PER_TASK))
  const totalSlots = eligibleDates.length * tasksPerDay

  const queue = []

  // Phase 1 — every unit gets one 'study' pass. This is the only phase
  // that's ever guaranteed a real (non-fabricated) reason to run first:
  // you can't review, quiz, or flashcard something you haven't opened.
  for (const unit of units) {
    queue.push({ ...unit, taskType: 'study' })
  }

  // Phase 2 — weak units (real quiz-average data from Sprint 8-13) get one
  // extra review pass before practice.
  for (const unit of units) {
    if (unit.weak) queue.push({ ...unit, taskType: 'review' })
  }

  // Phase 3 — every unit gets one practice pass, alternating quiz/
  // flashcards by index so the plan isn't all one task type.
  units.forEach((unit, i) => {
    queue.push({ ...unit, taskType: i % 2 === 0 ? 'quiz' : 'flashcards' })
  })

  // Phase 4 — if slots remain, a deeper Smart Study pass per unit.
  for (const unit of units) {
    queue.push({ ...unit, taskType: 'smart_study' })
  }

  const trimmed = queue.length > totalSlots
  const scheduledQueue = queue.slice(0, totalSlots)

  const tasks = []
  let dateIndex = 0
  let countToday = 0
  for (const item of scheduledQueue) {
    if (countToday >= tasksPerDay) {
      dateIndex += 1
      countToday = 0
    }
    if (dateIndex >= eligibleDates.length) break // ran out of days — shouldn't happen given totalSlots, kept as a safety net
    tasks.push({
      scheduledDate: eligibleDates[dateIndex],
      materialId: item.materialId,
      subjectId: item.subjectId,
      taskType: item.taskType,
    })
    countToday += 1
  }

  const scheduledMaterialIds = new Set(tasks.filter((t) => t.taskType === 'study').map((t) => t.materialId))

  return {
    tasks,
    meta: {
      estimatedMinutesPerTask: ESTIMATED_MINUTES_PER_TASK,
      tasksPerDay,
      totalSlots,
      totalTasksScheduled: tasks.length,
      unitsCount: units.length,
      unitsFullyCovered: scheduledMaterialIds.size,
      trimmed,
    },
  }
}
