import * as React from 'react'
import { motion } from 'framer-motion'
import { BookOpen, FileText, CheckCircle2, MessagesSquare } from 'lucide-react'
import { Topbar } from '@/layouts/topbar'
import { apiFetch } from '@/lib/api'
import * as subjectsApi from '@/features/subjects/subjects-api'
import * as materialsApi from '@/features/materials/materials-api'
import * as chatApi from '@/features/chat/chat-api'
import * as studyApi from '@/features/study/study-api'
import * as studyPlansApi from '@/features/study-plans/study-plans-api'
import { WelcomeCard } from '@/features/dashboard/components/welcome-card'
import { StatsGrid } from '@/features/dashboard/components/stats-grid'
import { QuickActions } from '@/features/dashboard/components/quick-actions'
import { AiAssistantCard } from '@/features/dashboard/components/ai-assistant-card'
import { ContinueStudying } from '@/features/dashboard/components/continue-studying'
import { RecentMaterials } from '@/features/dashboard/components/recent-materials'
import { DashboardSubjects } from '@/features/dashboard/components/dashboard-subjects'
import { StudyProgress } from '@/features/dashboard/components/study-progress'
import { RecentActivityFeed } from '@/features/dashboard/components/recent-activity-feed'
import { TodayTasksCard } from '@/features/dashboard/components/today-tasks-card'
import { RecommendedForYou } from '@/features/dashboard/components/recommended-for-you'
import { DashboardSkeleton } from '@/features/dashboard/components/dashboard-skeleton'

/**
 * Dashboard 2.0 (Sprint 8-6). Sprint 8-7 adds one more real data source —
 * GET /api/study/recent and GET /api/study/stats — layered on top of the
 * same three original endpoints. Still no invented numbers: every stat
 * and every list is a real count, a real row, or a real logged event.
 * The one metric intentionally left out remains "study streak" — there's
 * still no date-based session tracking that would make a streak
 * real; see SPRINT_HISTORY.md.
 */
export function DashboardPage() {
  const [profile, setProfile] = React.useState(null)
  const [loading, setLoading] = React.useState(true)

  const [subjects, setSubjects] = React.useState([])
  const [subjectsLoading, setSubjectsLoading] = React.useState(true)

  const [materials, setMaterials] = React.useState([])
  const [materialsLoading, setMaterialsLoading] = React.useState(true)

  const [conversations, setConversations] = React.useState([])
  const [conversationsLoading, setConversationsLoading] = React.useState(true)

  const [recentActivity, setRecentActivity] = React.useState([])
  const [recentActivityLoading, setRecentActivityLoading] = React.useState(true)

  const [studyStats, setStudyStats] = React.useState(null)
  const [studyStatsLoading, setStudyStatsLoading] = React.useState(true)

  const [streak, setStreak] = React.useState(null)
  const [streakLoading, setStreakLoading] = React.useState(true)

  const [todayTasks, setTodayTasks] = React.useState([])
  const [todayTasksLoading, setTodayTasksLoading] = React.useState(true)

  const [activityFeed, setActivityFeed] = React.useState([])
  const [activityFeedLoading, setActivityFeedLoading] = React.useState(true)
  const [activityFeedError, setActivityFeedError] = React.useState(false)

  // Sprint 8-20 — Learning Intelligence. Best-effort like every other
  // study fetch on this page, EXCEPT a genuine failure is surfaced as an
  // error (with retry) rather than silently collapsed into "no
  // recommendations" — see recommended-for-you.jsx's own reasoning.
  const [priorities, setPriorities] = React.useState([])
  const [prioritiesLoading, setPrioritiesLoading] = React.useState(true)
  const [prioritiesError, setPrioritiesError] = React.useState(false)

  // Sprint 8-9 — extracted so the "Recent Activity" card's error state
  // has something real to retry, unlike the rest of this page's
  // best-effort fetches (which intentionally degrade to an empty state
  // on failure rather than surface an error — see their own comments).
  // A failed activity-feed fetch specifically calls this out as an
  // error rather than silently showing "no activity yet," since those
  // two states mean very different things to a returning student.
  const loadActivityFeed = React.useCallback(() => {
    setActivityFeedLoading(true)
    setActivityFeedError(false)
    return studyApi
      .getActivityFeed({ limit: 8 })
      .then((data) => setActivityFeed(data.items))
      .catch(() => setActivityFeedError(true))
      .finally(() => setActivityFeedLoading(false))
  }, [])

  // Sprint 8-20 — see recommended-for-you.jsx for why this one
  // distinguishes a genuine error from a real empty result.
  const loadPriorities = React.useCallback(() => {
    setPrioritiesLoading(true)
    setPrioritiesError(false)
    return studyApi
      .getLearningPriorities({ limit: 4 })
      .then((data) => setPriorities(data.items))
      .catch(() => setPrioritiesError(true))
      .finally(() => setPrioritiesLoading(false))
  }, [])

  React.useEffect(() => {
    apiFetch('/api/auth/me')
      .then((data) => setProfile(data.profile))
      .catch(() => {
        // Non-fatal for the dashboard — greeting just falls back to "there".
      })
      .finally(() => setLoading(false))

    subjectsApi
      .listSubjects()
      .then((data) => setSubjects(data.subjects))
      .catch(() => setSubjects([]))
      .finally(() => setSubjectsLoading(false))

    materialsApi
      .listMaterials()
      .then((data) => setMaterials(data.materials))
      .catch(() => setMaterials([]))
      .finally(() => setMaterialsLoading(false))

    // Best-effort — conversations are a nice-to-have on "Continue
    // studying"; the section still works from materials alone if this
    // fails (e.g. an older backend without the Sprint 6B-1 endpoint).
    chatApi
      .listConversations()
      .then((data) => setConversations(data.conversations))
      .catch(() => setConversations([]))
      .finally(() => setConversationsLoading(false))

    // Sprint 8-7 — real recently-studied materials and real progress
    // counts. Both best-effort: an older backend without these routes,
    // or a fresh account with no history yet, should still render a
    // normal (empty) dashboard rather than an error.
    studyApi
      .getRecentActivity({ limit: 6 })
      .then((data) => setRecentActivity(data.items))
      .catch(() => setRecentActivity([]))
      .finally(() => setRecentActivityLoading(false))

    studyApi
      .getStudyStats()
      .then((data) => setStudyStats(data))
      .catch(() => setStudyStats(null))
      .finally(() => setStudyStatsLoading(false))

    // Sprint 8-13 — real day-streak, best-effort like every other study
    // fetch on this page.
    studyApi
      .getStudyStreak()
      .then((data) => setStreak(data))
      .catch(() => setStreak(null))
      .finally(() => setStreakLoading(false))

    // Sprint 8-14 — today's real study-plan tasks, best-effort like every
    // other study fetch on this page (a fresh account with no plan yet
    // just renders the normal empty state, never an error).
    studyPlansApi
      .getTodayTasks()
      .then((data) => setTodayTasks(data.items))
      .catch(() => setTodayTasks([]))
      .finally(() => setTodayTasksLoading(false))

    loadActivityFeed()
    loadPriorities()
  }, [loadActivityFeed, loadPriorities])

  const subjectsById = React.useMemo(
    () => Object.fromEntries(subjects.map((s) => [s.id, s])),
    [subjects]
  )

  const materialCounts = React.useMemo(() => {
    const counts = {}
    for (const material of materials) {
      counts[material.subject_id] = (counts[material.subject_id] || 0) + 1
    }
    return counts
  }, [materials])

  const readyCount = materials.filter((m) => m.processing_status === 'completed').length

  async function handleToggleTodayTask(task) {
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed'
    try {
      await studyPlansApi.updateTaskStatus(task.planId, task.id, nextStatus)
      setTodayTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)))
    } catch {
      // leave today's list as-is if the update failed to persist; the
      // checkbox is safe to retry
    }
  }

  const stats = [
    {
      key: 'subjects',
      label: 'Total subjects',
      icon: BookOpen,
      // Focus (blue) — core organizational unit, same family as primary nav.
      accent: 'focus',
      value: subjectsLoading ? '—' : String(subjects.length),
    },
    {
      key: 'materials',
      label: 'Study materials',
      icon: FileText,
      // Calm (green) — materials accumulating is a positive signal.
      accent: 'calm',
      value: materialsLoading ? '—' : String(materials.length),
    },
    {
      key: 'ready',
      label: 'Ready to study',
      icon: CheckCircle2,
      // Energy (orange) — this is the "go do something" stat.
      accent: 'energy',
      value: materialsLoading ? '—' : String(readyCount),
    },
    {
      key: 'conversations',
      label: 'AI conversations',
      icon: MessagesSquare,
      // Creative (pink) — AI features share one identity color app-wide.
      accent: 'creative',
      value: conversationsLoading ? '—' : String(conversations.length),
    },
  ]

  return (
    <>
      <Topbar title="Dashboard" />
      <div className="p-6 md:p-8">
        {loading ? (
          <DashboardSkeleton />
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-8"
          >
            <WelcomeCard
              displayName={profile?.display_name}
              subjectCount={subjectsLoading ? null : subjects.length}
              materialCount={materialsLoading ? null : materials.length}
            />
            <StatsGrid stats={stats} />
            <QuickActions />
            <AiAssistantCard />
            <StudyProgress stats={studyStats} streak={streak} loading={studyStatsLoading || streakLoading} />

            <TodayTasksCard items={todayTasks} loading={todayTasksLoading} onToggle={handleToggleTodayTask} />

            <RecommendedForYou
              items={priorities}
              loading={prioritiesLoading}
              error={prioritiesError}
              onRetry={loadPriorities}
              hasAnyMaterials={!materialsLoading && materials.length > 0}
            />

            <div className="grid gap-6 lg:grid-cols-2">
              <RecentActivityFeed
                items={activityFeed}
                loading={activityFeedLoading}
                error={activityFeedError}
                onRetry={loadActivityFeed}
              />
              <ContinueStudying
                conversations={conversations}
                materials={materials}
                recentActivity={recentActivity}
                subjectsById={subjectsById}
                loading={materialsLoading || conversationsLoading || recentActivityLoading}
              />
            </div>

            <RecentMaterials materials={materials} subjectsById={subjectsById} loading={materialsLoading} />

            <DashboardSubjects subjects={subjects} materialCounts={materialCounts} loading={subjectsLoading} />
          </motion.div>
        )}
      </div>
    </>
  )
}
