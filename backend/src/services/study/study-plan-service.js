import { supabaseAdmin } from '../../db/supabase-client.js'
import { getSubject } from '../subjects/subjects-service.js'
import { getMaterial, listMaterials, getMaterialsByIds } from '../materials/materials-service.js'
import { getWeakMaterials, getRecentMaterialActivity } from './study-activity-service.js'
import { getEligibleDates, buildSchedule } from './study-plan-scheduler.js'

/**
 * Sprint 8-14 — Study Planning & Calendar.
 *
 * Same ownership-scoping convention as every other service in this app:
 * supabaseAdmin bypasses RLS, so every query here filters by user_id
 * explicitly. Plans, their items, and their tasks are genuinely mutable
 * (unlike study_activity's append-only log), so this file does real
 * inserts/updates/deletes, not just inserts.
 *
 * Scheduling itself lives in study-plan-scheduler.js (pure, deterministic,
 * no database access) — this file's job is turning the user's actual
 * subjects/materials/progress into the ordered "units" list that
 * scheduler consumes, and persisting what it returns.
 */

function todayDateStr() {
  return new Date().toISOString().slice(0, 10)
}

async function getSubjectNamesById(userId, ids) {
  const uniqueIds = [...new Set(ids)].filter(Boolean)
  if (uniqueIds.length === 0) return new Map()
  const { data, error } = await supabaseAdmin.from('subjects').select('id, name').eq('user_id', userId).in('id', uniqueIds)
  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return new Map((data || []).map((s) => [s.id, s.name]))
}

/**
 * Expands the user's raw selection (subjectIds + materialIds) into the
 * real, ready-to-study material list the scheduler will actually
 * schedule, and separately verifies ownership of every id so a bad or
 * foreign id fails with a clean 400 rather than an FK error or, worse,
 * silently succeeding against someone else's data.
 *
 * A subject's own not-yet-processed materials are silently skipped (a
 * subject is a broad selection — "study everything ready in here" is the
 * honest reading of picking a subject before every upload has finished
 * processing). An individually-picked material that isn't ready yet is
 * instead rejected with a clear 400, since the student explicitly chose
 * that one file.
 */
async function resolveSelection(userId, { subjectIds = [], materialIds = [] }) {
  const subjects = []
  for (const subjectId of subjectIds) {
    const subject = await getSubject(userId, subjectId) // throws 404 if missing/not owned
    subjects.push(subject)
  }

  const directMaterials = []
  for (const materialId of materialIds) {
    const material = await getMaterial(userId, materialId) // throws 404 if missing/not owned
    if (material.processing_status !== 'completed') {
      throw Object.assign(new Error(`"${material.original_filename}" is still processing and can't be added to a plan yet.`), {
        status: 400,
      })
    }
    directMaterials.push(material)
  }

  const subjectMaterials = []
  for (const subject of subjects) {
    const materials = await listMaterials(userId, subject.id)
    for (const m of materials) {
      if (m.processing_status === 'completed') subjectMaterials.push(m)
    }
  }

  const unitsByMaterialId = new Map()
  for (const m of [...directMaterials, ...subjectMaterials]) {
    if (!unitsByMaterialId.has(m.id)) {
      unitsByMaterialId.set(m.id, { materialId: m.id, subjectId: m.subject_id })
    }
  }

  return {
    subjects,
    directMaterials,
    units: [...unitsByMaterialId.values()],
  }
}

/**
 * Orders units (one per material) by real Sprint 8-13 performance/
 * recency data — weakest quiz average first, then materials with no
 * recent activity, then everything else — so the deterministic scheduler
 * spends the plan's limited slots on what the student actually needs
 * most, without any AI call.
 */
async function prioritizeUnits(userId, units) {
  if (units.length === 0) return []

  const [weak, recent] = await Promise.all([
    getWeakMaterials(userId, { limit: 100 }),
    getRecentMaterialActivity(userId, { limit: 20 }),
  ])

  const weakIds = new Set(weak.map((m) => m.materialId))
  const recentIds = new Set(recent.map((m) => m.materialId))

  const rank = (unit) => {
    if (weakIds.has(unit.materialId)) return 0 // real quiz average below threshold — most urgent
    if (!recentIds.has(unit.materialId)) return 1 // no logged activity at all yet — needs a first pass
    return 2 // already studied recently and not flagged weak
  }

  return units
    .map((unit, index) => ({ ...unit, weak: weakIds.has(unit.materialId), _rank: rank(unit), _index: index }))
    .sort((a, b) => a._rank - b._rank || a._index - b._index)
    .map(({ _rank, _index, ...unit }) => unit)
}

export async function createStudyPlan(
  userId,
  { title, startDate, targetDate, availableDays, minutesPerDay, subjectIds = [], materialIds = [] }
) {
  const { subjects, directMaterials, units } = await resolveSelection(userId, { subjectIds, materialIds })

  if (units.length === 0) {
    throw Object.assign(
      new Error('No ready materials were found for the selected subjects/materials — upload or wait for processing to finish first.'),
      { status: 400 }
    )
  }

  const eligibleDates = getEligibleDates(startDate, targetDate, availableDays)
  if (eligibleDates.length === 0) {
    throw Object.assign(
      new Error('There are no available study days between the start date and the target date given the selected weekdays.'),
      { status: 400 }
    )
  }

  const { data: plan, error: planError } = await supabaseAdmin
    .from('study_plans')
    .insert({
      user_id: userId,
      title: title.trim(),
      start_date: startDate,
      target_date: targetDate,
      available_days: availableDays,
      minutes_per_day: minutesPerDay,
      status: 'active',
    })
    .select()
    .single()

  if (planError) throw Object.assign(new Error(planError.message), { status: 500 })

  try {
    const itemRows = [
      ...subjects.map((s) => ({ plan_id: plan.id, user_id: userId, subject_id: s.id, material_id: null })),
      ...directMaterials.map((m) => ({ plan_id: plan.id, user_id: userId, subject_id: null, material_id: m.id })),
    ]
    const { error: itemsError } = await supabaseAdmin.from('study_plan_items').insert(itemRows)
    if (itemsError) throw Object.assign(new Error(itemsError.message), { status: 500 })

    const orderedUnits = await prioritizeUnits(userId, units)
    const { tasks } = buildSchedule({ eligibleDates, minutesPerDay, units: orderedUnits })

    if (tasks.length > 0) {
      const taskRows = tasks.map((t) => ({
        plan_id: plan.id,
        user_id: userId,
        scheduled_date: t.scheduledDate,
        subject_id: t.subjectId,
        material_id: t.materialId,
        task_type: t.taskType,
        status: 'pending',
      }))
      const { error: tasksError } = await supabaseAdmin.from('study_plan_tasks').insert(taskRows)
      if (tasksError) throw Object.assign(new Error(tasksError.message), { status: 500 })
    }
  } catch (err) {
    // The plan header was created but a later step failed — clean up
    // rather than leave an empty/half-built plan behind. Cascade deletes
    // any items/tasks that did make it in.
    await supabaseAdmin.from('study_plans').delete().eq('id', plan.id).eq('user_id', userId)
    throw err
  }

  return getStudyPlan(userId, plan.id)
}

export async function listStudyPlans(userId) {
  const { data: plans, error } = await supabaseAdmin
    .from('study_plans')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  if (!plans || plans.length === 0) return []

  const { data: taskRows, error: taskError } = await supabaseAdmin
    .from('study_plan_tasks')
    .select('plan_id, status')
    .eq('user_id', userId)
    .in('plan_id', plans.map((p) => p.id))

  if (taskError) throw Object.assign(new Error(taskError.message), { status: 500 })

  const countsByPlan = new Map()
  for (const row of taskRows || []) {
    const counts = countsByPlan.get(row.plan_id) || { totalTasks: 0, completedTasks: 0 }
    counts.totalTasks += 1
    if (row.status === 'completed') counts.completedTasks += 1
    countsByPlan.set(row.plan_id, counts)
  }

  return plans.map((p) => ({
    ...p,
    ...(countsByPlan.get(p.id) || { totalTasks: 0, completedTasks: 0 }),
  }))
}

async function getOwnedPlan(userId, planId) {
  const { data, error } = await supabaseAdmin.from('study_plans').select('*').eq('user_id', userId).eq('id', planId).maybeSingle()
  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  if (!data) throw Object.assign(new Error('Study plan not found.'), { status: 404 })
  return data
}

export async function getStudyPlan(userId, planId) {
  const plan = await getOwnedPlan(userId, planId)

  const [{ data: itemRows, error: itemsError }, { data: taskRows, error: tasksError }] = await Promise.all([
    supabaseAdmin.from('study_plan_items').select('*').eq('plan_id', planId).eq('user_id', userId),
    supabaseAdmin
      .from('study_plan_tasks')
      .select('*')
      .eq('plan_id', planId)
      .eq('user_id', userId)
      .order('scheduled_date', { ascending: true }),
  ])
  if (itemsError) throw Object.assign(new Error(itemsError.message), { status: 500 })
  if (tasksError) throw Object.assign(new Error(tasksError.message), { status: 500 })

  const materialIds = [
    ...(itemRows || []).map((i) => i.material_id),
    ...(taskRows || []).map((t) => t.material_id),
  ].filter(Boolean)
  const subjectIds = [
    ...(itemRows || []).map((i) => i.subject_id),
    ...(taskRows || []).map((t) => t.subject_id),
  ].filter(Boolean)

  const materialsById = await getMaterialsByIds(userId, materialIds)
  const subjectNameById = await getSubjectNamesById(userId, subjectIds)

  const items = (itemRows || []).map((i) => ({
    id: i.id,
    subjectId: i.subject_id,
    subjectName: i.subject_id ? subjectNameById.get(i.subject_id) || null : null,
    materialId: i.material_id,
    materialName: i.material_id ? materialsById.get(i.material_id)?.original_filename || null : null,
  }))

  const tasks = (taskRows || []).map((t) => ({
    id: t.id,
    scheduledDate: t.scheduled_date,
    subjectId: t.subject_id,
    subjectName: t.subject_id ? subjectNameById.get(t.subject_id) || null : null,
    materialId: t.material_id,
    materialName: materialsById.get(t.material_id)?.original_filename || 'Untitled material',
    taskType: t.task_type,
    status: t.status,
    completedAt: t.completed_at,
  }))

  return {
    id: plan.id,
    title: plan.title,
    startDate: plan.start_date,
    targetDate: plan.target_date,
    availableDays: plan.available_days,
    minutesPerDay: plan.minutes_per_day,
    status: plan.status,
    createdAt: plan.created_at,
    updatedAt: plan.updated_at,
    items,
    tasks,
    totalTasks: tasks.length,
    completedTasks: tasks.filter((t) => t.status === 'completed').length,
  }
}

export async function updatePlanStatus(userId, planId, status) {
  await getOwnedPlan(userId, planId)
  const { error } = await supabaseAdmin.from('study_plans').update({ status }).eq('id', planId).eq('user_id', userId)
  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return getStudyPlan(userId, planId)
}

export async function deleteStudyPlan(userId, planId) {
  await getOwnedPlan(userId, planId)
  const { error } = await supabaseAdmin.from('study_plans').delete().eq('id', planId).eq('user_id', userId)
  if (error) throw Object.assign(new Error(error.message), { status: 500 })
}

/**
 * Rebuilds a plan's schedule from today forward. Completed tasks are a
 * real historical record and are always preserved; every pending/skipped
 * task is deleted and the remaining period is rescheduled fresh from the
 * plan's current items and today's weak/recent-activity data — so
 * "rebuild" genuinely re-evaluates progress rather than just re-running
 * the exact same schedule. Optionally accepts new startDate/targetDate/
 * availableDays/minutesPerDay to adjust the plan itself at the same time
 * (Part 3/goal #10's "adjust/rebuild the plan when needed").
 */
export async function regenerateStudyPlan(userId, planId, overrides = {}) {
  const plan = await getOwnedPlan(userId, planId)

  const startDate = overrides.startDate || plan.start_date
  const targetDate = overrides.targetDate || plan.target_date
  const availableDays = overrides.availableDays || plan.available_days
  const minutesPerDay = overrides.minutesPerDay || plan.minutes_per_day

  const effectiveStartDate = startDate > todayDateStr() ? startDate : todayDateStr()
  const eligibleDates = getEligibleDates(effectiveStartDate > targetDate ? targetDate : effectiveStartDate, targetDate, availableDays)

  const { data: itemRows, error: itemsError } = await supabaseAdmin
    .from('study_plan_items')
    .select('subject_id, material_id')
    .eq('plan_id', planId)
    .eq('user_id', userId)
  if (itemsError) throw Object.assign(new Error(itemsError.message), { status: 500 })

  const { units } = await resolveSelection(userId, {
    subjectIds: (itemRows || []).filter((i) => i.subject_id).map((i) => i.subject_id),
    materialIds: (itemRows || []).filter((i) => i.material_id).map((i) => i.material_id),
  })

  const { error: updateError } = await supabaseAdmin
    .from('study_plans')
    .update({ start_date: startDate, target_date: targetDate, available_days: availableDays, minutes_per_day: minutesPerDay })
    .eq('id', planId)
    .eq('user_id', userId)
  if (updateError) throw Object.assign(new Error(updateError.message), { status: 500 })

  const { error: deleteError } = await supabaseAdmin
    .from('study_plan_tasks')
    .delete()
    .eq('plan_id', planId)
    .eq('user_id', userId)
    .neq('status', 'completed')
  if (deleteError) throw Object.assign(new Error(deleteError.message), { status: 500 })

  if (eligibleDates.length > 0 && units.length > 0) {
    const orderedUnits = await prioritizeUnits(userId, units)
    const { tasks } = buildSchedule({ eligibleDates, minutesPerDay, units: orderedUnits })
    if (tasks.length > 0) {
      const taskRows = tasks.map((t) => ({
        plan_id: planId,
        user_id: userId,
        scheduled_date: t.scheduledDate,
        subject_id: t.subjectId,
        material_id: t.materialId,
        task_type: t.taskType,
        status: 'pending',
      }))
      const { error: insertError } = await supabaseAdmin.from('study_plan_tasks').insert(taskRows)
      if (insertError) throw Object.assign(new Error(insertError.message), { status: 500 })
    }
  }

  return getStudyPlan(userId, planId)
}

export async function updateTaskStatus(userId, planId, taskId, status) {
  await getOwnedPlan(userId, planId) // 404s if the plan isn't the caller's, before touching a task at all

  const { data, error } = await supabaseAdmin
    .from('study_plan_tasks')
    .update({ status, completed_at: status === 'completed' ? new Date().toISOString() : null })
    .eq('id', taskId)
    .eq('plan_id', planId)
    .eq('user_id', userId)
    .select()
    .maybeSingle()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  if (!data) throw Object.assign(new Error('Task not found.'), { status: 404 })
  return data
}

async function getTasksForDateRange(userId, startDateStr, endDateStr) {
  const { data, error } = await supabaseAdmin
    .from('study_plan_tasks')
    .select('*, study_plans!inner(status)')
    .eq('user_id', userId)
    .eq('study_plans.status', 'active')
    .gte('scheduled_date', startDateStr)
    .lte('scheduled_date', endDateStr)
    .order('scheduled_date', { ascending: true })

  if (error) throw Object.assign(new Error(error.message), { status: 500 })

  const rows = data || []
  const materialsById = await getMaterialsByIds(userId, rows.map((t) => t.material_id))
  const subjectNameById = await getSubjectNamesById(userId, rows.map((t) => t.subject_id))

  return rows.map((t) => ({
    id: t.id,
    planId: t.plan_id,
    scheduledDate: t.scheduled_date,
    subjectId: t.subject_id,
    subjectName: t.subject_id ? subjectNameById.get(t.subject_id) || null : null,
    materialId: t.material_id,
    materialName: materialsById.get(t.material_id)?.original_filename || 'Untitled material',
    taskType: t.task_type,
    status: t.status,
    completedAt: t.completed_at,
  }))
}

/** Sprint goal #6 — "See today's study tasks," across every active plan. */
export async function getTodayTasks(userId) {
  const today = todayDateStr()
  return getTasksForDateRange(userId, today, today)
}

/** Sprint goal #8 — "View upcoming study sessions," across every active plan. */
export async function getUpcomingTasks(userId, { days = 7 } = {}) {
  const today = new Date()
  const end = new Date(today)
  end.setUTCDate(end.getUTCDate() + Math.max(1, Math.min(days, 30)))
  return getTasksForDateRange(userId, todayDateStr(), end.toISOString().slice(0, 10))
}
