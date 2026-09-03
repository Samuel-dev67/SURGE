import * as React from 'react'
import { motion } from 'framer-motion'
import { Topbar } from '@/layouts/topbar'
import * as studyApi from '@/features/study/study-api'
import { RecentActivityFeed } from '@/features/dashboard/components/recent-activity-feed'
import { StreakCard } from '@/features/progress/components/streak-card'
import { QuizAnalyticsCard } from '@/features/progress/components/quiz-analytics-card'
import { FlashcardAnalyticsCard } from '@/features/progress/components/flashcard-analytics-card'
import { WeakTopicsCard } from '@/features/progress/components/weak-topics-card'
import { LearningPrioritiesCard } from '@/features/progress/components/learning-priorities-card'

/**
 * Sprint 8-13 — Progress & Learning Analytics.
 *
 * Answers the sprint's five questions with real, derived data only —
 * nothing here is fabricated or estimated beyond what study_activity
 * actually recorded:
 *   1. What have I studied?        -> Study History (reuses the same
 *                                      RecentActivityFeed the Dashboard
 *                                      already uses, at a larger limit)
 *   2. How well am I doing?        -> Quiz Analytics + Flashcard Reviews
 *   3. What topics am I weak in?   -> Needs Review (weak materials)
 *   4. Am I maintaining a streak?  -> Streak
 *   5. What should I review next?  -> Needs Review (recommendations)
 *
 * Every fetch here is independent and best-effort, matching the rest of
 * this app's dashboard-style pages: one failing endpoint degrades that
 * one card rather than blocking the page, and a failed activity-feed
 * fetch specifically surfaces an error (with retry) rather than a
 * misleading "no activity yet" empty state.
 */
export function ProgressPage() {
  const [streak, setStreak] = React.useState(null)
  const [streakLoading, setStreakLoading] = React.useState(true)

  const [quizAnalytics, setQuizAnalytics] = React.useState(null)
  const [quizLoading, setQuizLoading] = React.useState(true)

  const [flashcardAnalytics, setFlashcardAnalytics] = React.useState(null)
  const [flashcardLoading, setFlashcardLoading] = React.useState(true)

  const [weakTopics, setWeakTopics] = React.useState([])
  const [recommendations, setRecommendations] = React.useState([])
  const [reviewLoading, setReviewLoading] = React.useState(true)

  const [activityFeed, setActivityFeed] = React.useState([])
  const [activityFeedLoading, setActivityFeedLoading] = React.useState(true)
  const [activityFeedError, setActivityFeedError] = React.useState(false)

  // Sprint 8-20 — Learning Intelligence.
  const [priorities, setPriorities] = React.useState([])
  const [prioritiesLoading, setPrioritiesLoading] = React.useState(true)
  const [prioritiesError, setPrioritiesError] = React.useState(false)

  const loadPriorities = React.useCallback(() => {
    setPrioritiesLoading(true)
    setPrioritiesError(false)
    return studyApi
      .getLearningPriorities({ limit: 8 })
      .then((data) => setPriorities(data.items))
      .catch(() => setPrioritiesError(true))
      .finally(() => setPrioritiesLoading(false))
  }, [])

  const loadActivityFeed = React.useCallback(() => {
    setActivityFeedLoading(true)
    setActivityFeedError(false)
    return studyApi
      .getActivityFeed({ limit: 20 })
      .then((data) => setActivityFeed(data.items))
      .catch(() => setActivityFeedError(true))
      .finally(() => setActivityFeedLoading(false))
  }, [])

  React.useEffect(() => {
    studyApi
      .getStudyStreak()
      .then(setStreak)
      .catch(() => setStreak(null))
      .finally(() => setStreakLoading(false))

    studyApi
      .getQuizAnalytics()
      .then(setQuizAnalytics)
      .catch(() => setQuizAnalytics(null))
      .finally(() => setQuizLoading(false))

    studyApi
      .getFlashcardAnalytics()
      .then(setFlashcardAnalytics)
      .catch(() => setFlashcardAnalytics(null))
      .finally(() => setFlashcardLoading(false))

    Promise.all([studyApi.getWeakTopics({ limit: 5 }), studyApi.getRecommendations({ limit: 5 })])
      .then(([weak, recs]) => {
        setWeakTopics(weak.items)
        setRecommendations(recs.items)
      })
      .catch(() => {
        setWeakTopics([])
        setRecommendations([])
      })
      .finally(() => setReviewLoading(false))

    loadActivityFeed()
    loadPriorities()
  }, [loadActivityFeed, loadPriorities])

  return (
    <>
      <Topbar title="Progress" />
      <div className="p-6 md:p-8">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="space-y-6"
        >
          <div className="grid gap-6 lg:grid-cols-3">
            <StreakCard streak={streak} loading={streakLoading} />
            <div className="lg:col-span-2">
              <WeakTopicsCard weakTopics={weakTopics} recommendations={recommendations} loading={reviewLoading} />
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <QuizAnalyticsCard analytics={quizAnalytics} loading={quizLoading} />
            <FlashcardAnalyticsCard analytics={flashcardAnalytics} loading={flashcardLoading} />
          </div>

          <LearningPrioritiesCard
            items={priorities}
            loading={prioritiesLoading}
            error={prioritiesError}
            onRetry={loadPriorities}
          />

          <RecentActivityFeed
            items={activityFeed}
            loading={activityFeedLoading}
            error={activityFeedError}
            onRetry={loadActivityFeed}
          />
        </motion.div>
      </div>
    </>
  )
}
