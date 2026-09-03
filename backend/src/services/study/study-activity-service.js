import { supabaseAdmin } from '../../db/supabase-client.js'
import { getMaterialsByIds, listMaterials } from '../materials/materials-service.js'
import { computeLearningPriorities } from './learning-priority.js'

/**
 * Sprint 8-7. Same ownership-scoping convention as every other service in
 * this app: supabaseAdmin uses the service role key and bypasses RLS, so
 * every query here filters by user_id explicitly rather than relying on
 * RLS alone.
 *
 * This is an append-only event log (see migration 0010) backing three
 * real, lightweight things the Sprint 8-7 brief asked for:
 *   - "Continue Studying" using real last-viewed timestamps instead of a
 *     proxy over chat_conversations.updated_at
 *   - a "Study Progress" panel with real counts (quizzes completed,
 *     flashcard sessions, materials studied) — never invented streaks/XP
 *   - Study Mode's checklist on the Material Study Hub, backed by real
 *     per-material history instead of client-only session state
 */

const RECENT_FETCH_MULTIPLIER = 6 // over-fetch before dedupe (see getRecentMaterialActivity)
const MAX_RECENT_LIMIT = 20

export async function logActivity(userId, { subjectId = null, materialId = null, activityType, score, scoreTotal, itemCount }) {
  const { data, error } = await supabaseAdmin
    .from('study_activity')
    .insert({
      user_id: userId,
      subject_id: subjectId,
      material_id: materialId,
      activity_type: activityType,
      score: score ?? null,
      score_total: scoreTotal ?? null,
      item_count: itemCount ?? null,
    })
    .select()
    .single()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return data
}

/**
 * One row per distinct material, the most recent activity for that
 * material, across any activity type. This is what "recently studied
 * materials" actually means — a student re-opening the same material to
 * take another quiz should bump it to the top, not create a second entry.
 *
 * Deduping happens in JS rather than SQL (`DISTINCT ON` isn't exposed by
 * supabase-js's query builder) — same tradeoff search-service.js already
 * makes for merging title/content chat matches. Over-fetches
 * RECENT_FETCH_MULTIPLIER × limit rows before deduping so a burst of
 * repeat events on one material can't crowd out genuinely distinct ones.
 */
export async function getRecentMaterialActivity(userId, { subjectId, limit = 5 } = {}) {
  const boundedLimit = Math.max(1, Math.min(limit, MAX_RECENT_LIMIT))

  let query = supabaseAdmin
    .from('study_activity')
    .select('material_id, subject_id, activity_type, created_at')
    .eq('user_id', userId)
    .not('material_id', 'is', null)
    .order('created_at', { ascending: false })
    .limit(boundedLimit * RECENT_FETCH_MULTIPLIER)

  if (subjectId) query = query.eq('subject_id', subjectId)

  const { data, error } = await query
  if (error) throw Object.assign(new Error(error.message), { status: 500 })

  const seen = new Set()
  const deduped = []
  for (const row of data || []) {
    if (seen.has(row.material_id)) continue
    seen.add(row.material_id)
    deduped.push(row)
    if (deduped.length >= boundedLimit) break
  }

  if (deduped.length === 0) return []

  const materialsById = await getMaterialsByIds(userId, deduped.map((r) => r.material_id))
  const subjectNameById = await getSubjectNamesById(userId, deduped.map((r) => r.subject_id))

  // A material or subject can be deleted after the activity row was
  // logged (cascade removes the row too, so in practice this filters
  // nothing today — kept as a safety net rather than assuming cascade
  // timing) — skip rows that no longer resolve to a real material.
  return deduped
    .filter((row) => materialsById.has(row.material_id))
    .map((row) => ({
      materialId: row.material_id,
      materialName: materialsById.get(row.material_id)?.original_filename || 'Untitled material',
      subjectId: row.subject_id,
      subjectName: subjectNameById.get(row.subject_id) || null,
      activityType: row.activity_type,
      lastActivityAt: row.created_at,
    }))
}

/**
 * Small counts only — no derived "grade," no streak, no percentage
 * unless it's a straightforward real aggregate. materialsStudied counts
 * distinct materials with at least one logged event, computed in JS
 * (supabase-js doesn't expose COUNT DISTINCT directly).
 */
export async function getStudyStats(userId) {
  const [quizRows, flashcardRows, viewedRows] = await Promise.all([
    supabaseAdmin
      .from('study_activity')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('activity_type', 'quiz_completed'),
    supabaseAdmin
      .from('study_activity')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('activity_type', 'flashcard_session_completed'),
    supabaseAdmin.from('study_activity').select('material_id').eq('user_id', userId).not('material_id', 'is', null),
  ])

  if (quizRows.error) throw Object.assign(new Error(quizRows.error.message), { status: 500 })
  if (flashcardRows.error) throw Object.assign(new Error(flashcardRows.error.message), { status: 500 })
  if (viewedRows.error) throw Object.assign(new Error(viewedRows.error.message), { status: 500 })

  const materialsStudied = new Set((viewedRows.data || []).map((r) => r.material_id)).size

  return {
    quizzesCompleted: quizRows.count || 0,
    flashcardSessionsCompleted: flashcardRows.count || 0,
    materialsStudied,
  }
}

/**
 * Study Mode checklist support (Material Study Hub). Returns which of
 * the persisted, material-scoped activity types have ever happened for
 * this material — real signals only. "Ask AI Questions" is intentionally
 * absent: chat_conversations is scoped to a subject, not a material (see
 * migration 0004), so there is no real per-material signal for it yet;
 * SPRINT_HISTORY.md documents this as a known limitation rather than
 * inventing one.
 */
export async function getMaterialActivitySummary(userId, materialId) {
  const { data, error } = await supabaseAdmin
    .from('study_activity')
    .select('activity_type')
    .eq('user_id', userId)
    .eq('material_id', materialId)

  if (error) throw Object.assign(new Error(error.message), { status: 500 })

  const types = new Set((data || []).map((r) => r.activity_type))
  return {
    summaryGenerated: types.has('summary_generated'),
    quizCompleted: types.has('quiz_completed'),
    flashcardSessionCompleted: types.has('flashcard_session_completed'),
    // Sprint 8-12: Smart Study. Same real-signal convention as the three
    // above — true only once a session has actually been logged (see
    // smart-study.jsx), never inferred from opening the page.
    studySessionCompleted: types.has('study_session_completed'),
  }
}

/**
 * Sprint 8-9 — "Recent Activity" feed for the Dashboard. Deliberately
 * separate from getRecentMaterialActivity() above: that function
 * dedupes to one row per material (right for "Continue Studying," where
 * re-opening the same material shouldn't create a second entry) — this
 * one returns the real individual events in order, since an activity
 * log is supposed to show "you completed a quiz, then generated a
 * summary" as two distinct lines, not collapse them into one.
 *
 * Returns enough per-event detail (score/itemCount included) for the
 * frontend to build a human-readable sentence per activity type without
 * a second round trip.
 */
export async function getRecentActivityFeed(userId, { limit = 8 } = {}) {
  const boundedLimit = Math.max(1, Math.min(limit, MAX_RECENT_LIMIT))

  const { data, error } = await supabaseAdmin
    .from('study_activity')
    .select('id, material_id, subject_id, activity_type, score, score_total, item_count, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(boundedLimit)

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  if (!data || data.length === 0) return []

  const materialsById = await getMaterialsByIds(userId, data.map((r) => r.material_id))
  const subjectNameById = await getSubjectNamesById(userId, data.map((r) => r.subject_id))

  return data.map((row) => ({
    id: row.id,
    activityType: row.activity_type,
    materialId: row.material_id,
    materialName: row.material_id ? materialsById.get(row.material_id)?.original_filename || null : null,
    subjectId: row.subject_id,
    subjectName: row.subject_id ? subjectNameById.get(row.subject_id) || null : null,
    score: row.score,
    scoreTotal: row.score_total,
    itemCount: row.item_count,
    createdAt: row.created_at,
  }))
}

/**
 * Sprint 8-13 — Progress & Learning Analytics.
 *
 * Everything below is derived entirely from the existing study_activity
 * rows logged since Sprint 8-7 (quiz_completed's real score/scoreTotal,
 * flashcard_session_completed's real itemCount, and every event's real
 * created_at). No new table, no new columns, no invented numbers — see
 * SPRINT_HISTORY.md's Sprint 8-13 entry for the inspection that led to
 * this being additive-only.
 */

const MAX_ANALYTICS_ROWS = 500 // generous cap for a per-user aggregate query; documented in getStudyStreak below

/**
 * Real quiz performance, computed from every quiz_completed row's actual
 * score/scoreTotal — never recomputed or invented. `byMaterial` gives the
 * per-material breakdown getWeakMaterials() below builds on, since this
 * schema has no per-question topic tag to derive anything finer-grained
 * than "which material was this quiz on."
 */
export async function getQuizAnalytics(userId, { subjectId, recentLimit = 10 } = {}) {
  let query = supabaseAdmin
    .from('study_activity')
    .select('material_id, subject_id, score, score_total, created_at')
    .eq('user_id', userId)
    .eq('activity_type', 'quiz_completed')
    .order('created_at', { ascending: true })
    .limit(MAX_ANALYTICS_ROWS)

  if (subjectId) query = query.eq('subject_id', subjectId)

  const { data, error } = await query
  if (error) throw Object.assign(new Error(error.message), { status: 500 })

  const rows = data || []
  const scored = rows.filter((r) => Number.isInteger(r.score) && Number.isInteger(r.score_total) && r.score_total > 0)

  const materialsById = await getMaterialsByIds(userId, rows.map((r) => r.material_id))
  const subjectNameById = await getSubjectNamesById(userId, rows.map((r) => r.subject_id))

  const percent = (r) => Math.round((r.score / r.score_total) * 100)

  const byMaterialMap = new Map()
  for (const r of scored) {
    if (!r.material_id || !materialsById.has(r.material_id)) continue
    const entry = byMaterialMap.get(r.material_id) || {
      materialId: r.material_id,
      materialName: materialsById.get(r.material_id)?.original_filename || 'Untitled material',
      subjectId: r.subject_id,
      subjectName: r.subject_id ? subjectNameById.get(r.subject_id) || null : null,
      attempts: 0,
      percentSum: 0,
      bestPercent: 0,
      lastAttemptAt: r.created_at,
    }
    entry.attempts += 1
    entry.percentSum += percent(r)
    entry.bestPercent = Math.max(entry.bestPercent, percent(r))
    entry.lastAttemptAt = r.created_at // rows are ascending, so the last write wins as most recent
    byMaterialMap.set(r.material_id, entry)
  }

  const byMaterial = [...byMaterialMap.values()].map((m) => ({
    ...m,
    averagePercent: Math.round(m.percentSum / m.attempts),
    percentSum: undefined,
  }))

  const recentTrend = scored.slice(-recentLimit).map((r) => ({
    materialId: r.material_id,
    materialName: r.material_id ? materialsById.get(r.material_id)?.original_filename || null : null,
    percent: percent(r),
    score: r.score,
    scoreTotal: r.score_total,
    createdAt: r.created_at,
  }))

  return {
    quizzesCompleted: rows.length,
    totalQuestionsAttempted: scored.reduce((sum, r) => sum + r.score_total, 0),
    averageScorePercent: scored.length ? Math.round(scored.reduce((sum, r) => sum + percent(r), 0) / scored.length) : null,
    bestScorePercent: scored.length ? Math.max(...scored.map(percent)) : null,
    recentTrend,
    byMaterial: byMaterial.sort((a, b) => new Date(b.lastAttemptAt) - new Date(a.lastAttemptAt)),
  }
}

/**
 * Real flashcard review activity, computed from every
 * flashcard_session_completed row's actual itemCount. No confidence/
 * per-card rating exists anywhere in this schema (checked quiz.jsx,
 * flashcards.jsx, and migration 0010 — there is no such column or client
 * state to read), so metrics stop at the session/card-count level rather
 * than fabricating a mastery signal that was never collected.
 */
export async function getFlashcardAnalytics(userId, { subjectId, recentLimit = 10 } = {}) {
  let query = supabaseAdmin
    .from('study_activity')
    .select('material_id, subject_id, item_count, created_at')
    .eq('user_id', userId)
    .eq('activity_type', 'flashcard_session_completed')
    .order('created_at', { ascending: true })
    .limit(MAX_ANALYTICS_ROWS)

  if (subjectId) query = query.eq('subject_id', subjectId)

  const { data, error } = await query
  if (error) throw Object.assign(new Error(error.message), { status: 500 })

  const rows = data || []
  const materialsById = await getMaterialsByIds(userId, rows.map((r) => r.material_id))
  const subjectNameById = await getSubjectNamesById(userId, rows.map((r) => r.subject_id))

  const byMaterialMap = new Map()
  for (const r of rows) {
    if (!r.material_id || !materialsById.has(r.material_id)) continue
    const entry = byMaterialMap.get(r.material_id) || {
      materialId: r.material_id,
      materialName: materialsById.get(r.material_id)?.original_filename || 'Untitled material',
      subjectId: r.subject_id,
      subjectName: r.subject_id ? subjectNameById.get(r.subject_id) || null : null,
      sessions: 0,
      cardsReviewed: 0,
      lastReviewedAt: r.created_at,
    }
    entry.sessions += 1
    entry.cardsReviewed += Number.isInteger(r.item_count) ? r.item_count : 0
    entry.lastReviewedAt = r.created_at
    byMaterialMap.set(r.material_id, entry)
  }

  const recentSessions = rows.slice(-recentLimit).map((r) => ({
    materialId: r.material_id,
    materialName: r.material_id ? materialsById.get(r.material_id)?.original_filename || null : null,
    itemCount: r.item_count,
    createdAt: r.created_at,
  }))

  return {
    sessionsCompleted: rows.length,
    cardsReviewed: rows.reduce((sum, r) => sum + (Number.isInteger(r.item_count) ? r.item_count : 0), 0),
    lastReviewedAt: rows.length ? rows[rows.length - 1].created_at : null,
    recentSessions,
    byMaterial: [...byMaterialMap.values()].sort((a, b) => new Date(b.lastReviewedAt) - new Date(a.lastReviewedAt)),
  }
}

/**
 * Real day-streak, computed from the distinct calendar days (UTC) on
 * which any study_activity event exists — no separate "session" or
 * "daily goal" table needed since every real study action already
 * writes a timestamped row. This is the smallest-possible honest
 * streak: unlike Sprint 8-7/8-9's explicit refusal to add one, that
 * refusal was because no activity log existed yet at all — it does now.
 *
 * Known limitation, stated rather than hidden: days are bucketed in UTC,
 * not the student's local timezone (the backend has no reliable signal
 * for that), so a student studying late at night may see a day boundary
 * land differently than their own calendar. Also capped at the most
 * recent MAX_ANALYTICS_ROWS activity rows — a student who logs many
 * events per day for a very long time could theoretically undercount a
 * multi-year streak; documented rather than solved with an unbounded
 * query.
 */
export async function getStudyStreak(userId) {
  const { data, error } = await supabaseAdmin
    .from('study_activity')
    .select('created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(MAX_ANALYTICS_ROWS)

  if (error) throw Object.assign(new Error(error.message), { status: 500 })

  const toDateStr = (iso) => new Date(iso).toISOString().slice(0, 10)
  const daySet = new Set((data || []).map((r) => toDateStr(r.created_at)))

  const todayStr = toDateStr(new Date().toISOString())
  const cursor = new Date()
  const studiedToday = daySet.has(todayStr)
  if (!studiedToday) cursor.setUTCDate(cursor.getUTCDate() - 1) // don't break the streak just because today isn't over yet

  let currentStreak = 0
  while (daySet.has(cursor.toISOString().slice(0, 10))) {
    currentStreak += 1
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }

  const last7Days = []
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date()
    d.setUTCDate(d.getUTCDate() - i)
    const dateStr = d.toISOString().slice(0, 10)
    last7Days.push({
      date: dateStr,
      label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
      studied: daySet.has(dateStr),
    })
  }

  return { currentStreak, studiedToday, last7Days }
}

/**
 * "Weak topics" (sprint goal #3), scoped to what this schema can honestly
 * support: study_activity has no per-question topic tag, so the finest
 * real grain available is per-material quiz performance — the same
 * "material as unit of study" granularity Study Mode/Smart Study already
 * use elsewhere in this app. A material only appears here once it has at
 * least one real quiz attempt; nothing is inferred for untested material.
 */
export async function getWeakMaterials(userId, { subjectId, limit = 5, thresholdPercent = 70 } = {}) {
  const { byMaterial } = await getQuizAnalytics(userId, { subjectId })
  return byMaterial
    .filter((m) => m.averagePercent < thresholdPercent)
    .sort((a, b) => a.averagePercent - b.averagePercent)
    .slice(0, limit)
}

/**
 * "What should I review next?" (sprint goal #5) — deterministic rules
 * over real data only, per the PRD's own instruction to start with
 * deterministic performance rules before any AI-generated suggestions.
 * Two real signals, combined and deduped by material:
 *   - weak: quiz average below thresholdPercent (getWeakMaterials above)
 *   - stale: a material with at least one activity event, not touched
 *     in staleDays or more
 * No new data is invented — a material with no activity at all never
 * appears here, since "you haven't started this yet" isn't the same
 * recommendation as "you should review this again."
 */
export async function getStudyRecommendations(userId, { limit = 5, thresholdPercent = 70, staleDays = 7 } = {}) {
  const [weakMaterials, recent] = await Promise.all([
    getWeakMaterials(userId, { limit, thresholdPercent }),
    getRecentMaterialActivity(userId, { limit: 20 }),
  ])

  const staleCutoff = Date.now() - staleDays * 24 * 60 * 60 * 1000
  const weakIds = new Set(weakMaterials.map((m) => m.materialId))

  const recommendations = weakMaterials.map((m) => ({
    type: 'weak_topic',
    materialId: m.materialId,
    materialName: m.materialName,
    subjectId: m.subjectId,
    subjectName: m.subjectName,
    reason: `Quiz average is ${m.averagePercent}% across ${m.attempts} attempt${m.attempts === 1 ? '' : 's'}.`,
  }))

  for (const item of recent) {
    if (weakIds.has(item.materialId)) continue // already recommended as a weak topic, don't duplicate
    if (new Date(item.lastActivityAt).getTime() > staleCutoff) continue
    recommendations.push({
      type: 'stale_review',
      materialId: item.materialId,
      materialName: item.materialName,
      subjectId: item.subjectId,
      subjectName: item.subjectName,
      reason: `Last studied ${new Date(item.lastActivityAt).toLocaleDateString()} — due for review.`,
    })
    if (recommendations.length >= limit) break
  }

  return recommendations.slice(0, limit)
}

/**
 * Sprint 8-20 — Learning Intelligence.
 *
 * Pool size for the intermediate lists getLearningPriorities() below
 * fetches before merging/scoring/slicing to the caller's real limit. A
 * generous constant so a student with many weak/stale/never-studied
 * materials doesn't lose real signal to an early slice before scoring
 * has a chance to rank everything — the final `.slice(0, limit)` inside
 * computeLearningPriorities() is what actually bounds the response.
 */
const PRIORITY_CANDIDATE_POOL = 50

/**
 * "Never studied" (sprint goal #2/never-studied materials) — a real,
 * fully-processed material with zero study_activity rows, ever. Computed
 * as a set difference in JS (materials minus materials-with-any-
 * activity), same "can't COUNT DISTINCT / can't easily NOT IN via
 * supabase-js query builder, so dedupe/diff in JS" tradeoff already used
 * throughout this file (getRecentMaterialActivity, getStudyStats).
 *
 * Only processing_status === 'completed' materials are eligible — a
 * still-processing or failed material genuinely can't be studied yet,
 * so it isn't "neglected."
 */
export async function getNeverStudiedMaterials(userId, { subjectId, limit = 5 } = {}) {
  const boundedLimit = Math.max(1, Math.min(limit, PRIORITY_CANDIDATE_POOL))

  const [allMaterials, activityRows] = await Promise.all([
    listMaterials(userId, subjectId || undefined),
    supabaseAdmin.from('study_activity').select('material_id').eq('user_id', userId).not('material_id', 'is', null),
  ])

  if (activityRows.error) throw Object.assign(new Error(activityRows.error.message), { status: 500 })

  const studiedIds = new Set((activityRows.data || []).map((r) => r.material_id))
  const neverStudied = (allMaterials || [])
    .filter((m) => m.processing_status === 'completed' && !studiedIds.has(m.id))
    // Oldest upload first — a material sitting unstudied the longest is
    // the most honestly "neglected" ordering without inventing a score
    // here (computeLearningPriorities applies the real, documented
    // weight; this function just returns real candidates in a sensible
    // real order).
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    .slice(0, boundedLimit)

  if (neverStudied.length === 0) return []

  const subjectNameById = await getSubjectNamesById(userId, neverStudied.map((m) => m.subject_id))

  return neverStudied.map((m) => ({
    materialId: m.id,
    materialName: m.original_filename || 'Untitled material',
    subjectId: m.subject_id,
    subjectName: m.subject_id ? subjectNameById.get(m.subject_id) || null : null,
    uploadedAt: m.created_at,
  }))
}

/**
 * Materials with a real, currently-pending study_plan_tasks row
 * (Sprint 8-14 table, reused read-only — not a second schedule) whose
 * scheduled_date is today or earlier. "Overdue or due today" rather than
 * "any pending task ever" — a task scheduled two weeks from now isn't a
 * neglect signal yet.
 */
export async function getIncompleteTaskMaterialSignals(userId, { subjectId, limit = 5 } = {}) {
  const boundedLimit = Math.max(1, Math.min(limit, PRIORITY_CANDIDATE_POOL))
  const todayStr = new Date().toISOString().slice(0, 10)

  let query = supabaseAdmin
    .from('study_plan_tasks')
    .select('material_id, subject_id, scheduled_date, task_type')
    .eq('user_id', userId)
    .eq('status', 'pending')
    .lte('scheduled_date', todayStr)
    .order('scheduled_date', { ascending: true })
    .limit(PRIORITY_CANDIDATE_POOL * RECENT_FETCH_MULTIPLIER)

  if (subjectId) query = query.eq('subject_id', subjectId)

  const { data, error } = await query
  if (error) throw Object.assign(new Error(error.message), { status: 500 })

  const seen = new Set()
  const deduped = []
  for (const row of data || []) {
    if (!row.material_id || seen.has(row.material_id)) continue
    seen.add(row.material_id)
    deduped.push(row)
    if (deduped.length >= boundedLimit) break
  }

  if (deduped.length === 0) return []

  const materialsById = await getMaterialsByIds(userId, deduped.map((r) => r.material_id))
  const subjectNameById = await getSubjectNamesById(userId, deduped.map((r) => r.subject_id))

  return deduped
    .filter((row) => materialsById.has(row.material_id))
    .map((row) => ({
      materialId: row.material_id,
      materialName: materialsById.get(row.material_id)?.original_filename || 'Untitled material',
      subjectId: row.subject_id,
      subjectName: row.subject_id ? subjectNameById.get(row.subject_id) || null : null,
      dueDate: row.scheduled_date,
      // Sprint 8-21: the real task_type already stored on this row
      // (study/review/quiz/flashcards/smart_study — migration 0013's
      // check constraint) — a material with more than one pending task
      // keeps the earliest-due row's type, matching this function's
      // existing dedupe-by-earliest-scheduled_date behavior above.
      // Threaded through so a recommendation can point at the task's
      // own intended activity instead of always landing on Material
      // Detail (see computeLearningPriorities()/getRecommendationAction()).
      taskType: row.task_type || null,
    }))
}

/**
 * Sprint 8-20 — Learning Intelligence's single coherent endpoint (per
 * the brief's own preference for one endpoint over many tiny ones when
 * the data naturally belongs together). Fetches the four real signal
 * sources in parallel, then hands them to the pure, unit-tested
 * computeLearningPriorities() (learning-priority.js) for scoring,
 * merging, and deterministic ordering.
 *
 * Distinct from getStudyRecommendations() above (Sprint 8-13), which is
 * left completely unchanged and keeps serving the Progress page's
 * existing "Needs Review" card — this is additive, not a replacement.
 *
 * An optional `materialId` scopes the result to one material (Material
 * Detail's contextual "Recommended next" hint) by post-filtering the
 * already-ranked list — the underlying computation is unchanged, so the
 * score a material gets here is the same score it would get in the
 * unscoped list.
 */
export async function getLearningPriorities(
  userId,
  { subjectId, materialId, limit = 6, thresholdPercent = 70, staleDays = 7 } = {}
) {
  const [weakMaterials, recentActivity, neverStudied, pendingTasks] = await Promise.all([
    getWeakMaterials(userId, { subjectId, limit: PRIORITY_CANDIDATE_POOL, thresholdPercent }),
    getRecentMaterialActivity(userId, { subjectId, limit: MAX_RECENT_LIMIT }),
    getNeverStudiedMaterials(userId, { subjectId, limit: PRIORITY_CANDIDATE_POOL }),
    getIncompleteTaskMaterialSignals(userId, { subjectId, limit: PRIORITY_CANDIDATE_POOL }),
  ])

  const boundedLimit = materialId ? PRIORITY_CANDIDATE_POOL : Math.max(1, Math.min(limit, 20))

  let items = computeLearningPriorities({
    weakMaterials,
    recentActivity,
    neverStudiedMaterials: neverStudied,
    pendingTaskMaterials: pendingTasks,
    thresholdPercent,
    staleDays,
    limit: boundedLimit,
  })

  if (materialId) {
    items = items.filter((p) => p.materialId === materialId).slice(0, 1)
  }

  return {
    items,
    counts: {
      weak: weakMaterials.length,
      neverStudied: neverStudied.length,
      planTasksPending: pendingTasks.length,
    },
  }
}

/**
 * Same pattern as materials-service.js's getMaterialsByIds and
 * search-service.js's private getSubjectNamesById — small ownership-
 * scoped batch lookup, missing/foreign ids degrade to absent from the
 * map rather than throwing.
 */
async function getSubjectNamesById(userId, ids) {
  const uniqueIds = [...new Set(ids)].filter(Boolean)
  if (uniqueIds.length === 0) return new Map()

  const { data, error } = await supabaseAdmin.from('subjects').select('id, name').eq('user_id', userId).in('id', uniqueIds)

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return new Map((data || []).map((s) => [s.id, s.name]))
}
