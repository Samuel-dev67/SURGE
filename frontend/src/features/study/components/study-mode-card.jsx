import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Circle, ArrowRight, BookOpen, MessageSquare, HelpCircle, Layers, GraduationCap } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import * as studyApi from '@/features/study/study-api'

/**
 * Sprint 8-7 — Study Mode (brief section 7). A lightweight checklist for
 * one material: Review Summary, Ask AI Questions, Smart Study (Sprint
 * 8-12), Take Quiz, Review Flashcards. Deliberately NOT a learning-
 * management system — no scheduling, no required order enforcement,
 * just "here's what's left and here's the next thing to do."
 *
 * Checkmarks are backed by real persisted study_activity events
 * (GET /api/study/materials/:id/activity-summary) — never a client-only
 * session flag that resets on reload, and never invented. "Ask AI
 * Questions" is the one step that never shows a checkmark: chat
 * conversations are scoped to a subject, not a single material (see
 * migration 0004), so there is no real per-material signal to check it
 * against yet. Rather than fake one, it's always shown as an open,
 * actionable step. Documented as a known limitation in SPRINT_HISTORY.md.
 */
export function StudyModeCard({ materialId, subjectId, isReady, onSummarizeClick }) {
  const navigate = useNavigate()
  const [summary, setSummary] = React.useState(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    let cancelled = false
    studyApi
      .getMaterialActivitySummary(materialId)
      .then((data) => {
        if (!cancelled) setSummary(data.summary)
      })
      .catch(() => {
        if (!cancelled) {
          setSummary({
            summaryGenerated: false,
            quizCompleted: false,
            flashcardSessionCompleted: false,
            studySessionCompleted: false,
          })
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [materialId])

  const steps = [
    {
      key: 'summary',
      label: 'Review Summary',
      icon: BookOpen,
      done: Boolean(summary?.summaryGenerated),
      action: () => onSummarizeClick?.(),
    },
    {
      key: 'chat',
      label: 'Ask AI Questions',
      icon: MessageSquare,
      done: false, // see file header — no real per-material signal exists yet
      action: () => navigate(`/chat?subjectId=${subjectId}`),
    },
    {
      key: 'smart-study',
      label: 'Smart Study',
      icon: GraduationCap,
      done: Boolean(summary?.studySessionCompleted),
      action: () => navigate(`/materials/${materialId}/smart-study`),
    },
    {
      key: 'quiz',
      label: 'Take Quiz',
      icon: HelpCircle,
      done: Boolean(summary?.quizCompleted),
      action: () => navigate(`/materials/${materialId}/quiz`),
    },
    {
      key: 'flashcards',
      label: 'Review Flashcards',
      icon: Layers,
      done: Boolean(summary?.flashcardSessionCompleted),
      action: () => navigate(`/materials/${materialId}/flashcards`),
    },
  ]

  // "Continue Studying" jumps to the first step that isn't done yet
  // (excluding chat's always-open one, so a student who has genuinely
  // finished summary/quiz/flashcards doesn't get stuck being sent back
  // to chat every time) — falling back to chat if everything else with
  // a real signal is complete.
  const nextStep = steps.find((s) => s.key !== 'chat' && !s.done) || steps.find((s) => s.key === 'chat')

  return (
    <Card className="space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg">Study Mode</h2>
        {!loading && (
          <Button size="sm" className="gap-1.5" disabled={!isReady} onClick={nextStep.action}>
            Continue Studying <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

      <div className="space-y-1.5">
        {steps.map((step) => {
          const StepIcon = step.icon
          return (
            <button
              key={step.key}
              type="button"
              disabled={!isReady}
              onClick={step.action}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-ink/5 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-paper/5"
            >
              {loading ? (
                <Circle className="h-4 w-4 shrink-0 text-ink-soft/40 dark:text-fog/40" />
              ) : step.done ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-calm" />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-ink-soft/50 dark:text-fog/50" />
              )}
              <StepIcon className="h-4 w-4 shrink-0 text-ink-soft dark:text-fog" strokeWidth={1.75} />
              <span className={step.done ? 'text-ink-soft line-through dark:text-fog' : ''}>{step.label}</span>
            </button>
          )
        })}
      </div>

      {!isReady && (
        <p className="text-xs text-ink-soft dark:text-fog">
          Study Mode unlocks once this file finishes processing.
        </p>
      )}
    </Card>
  )
}
