import * as React from 'react'
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Loader2,
  AlertCircle,
  RefreshCw,
  BookOpen,
  Lightbulb,
  GraduationCap,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Layers,
} from 'lucide-react'
import { Topbar } from '@/layouts/topbar'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ExplanationModeSelector } from '@/features/chat/components/explanation-mode-selector'
import { EXPLANATION_MODES } from '@/features/chat/explanation-modes'
import * as materialsApi from '@/features/materials/materials-api'
import * as subjectsApi from '@/features/subjects/subjects-api'
import * as studyApi from '@/features/study/study-api'
import * as smartStudyApi from '@/features/smart-study/smart-study-api'

/**
 * Small citation badge, matching QuizPage's/FlashcardsPage's/
 * MaterialSummary's CitationList — kept as its own copy for the same
 * reason those aren't shared/exported: one more small caller didn't
 * justify pulling it into a shared location this sprint.
 */
function CitationList({ citations }) {
  if (!citations || citations.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {citations.map((c) => (
        <span
          key={c.excerptNumber}
          className="inline-flex items-center gap-1 rounded-full bg-paper-dim/60 px-2 py-0.5 text-[11px] text-ink-soft dark:bg-charcoal-raised dark:text-fog"
        >
          <BookOpen className="h-3 w-3" />
          Study Excerpt {c.excerptNumber}
        </span>
      ))}
    </div>
  )
}

const WHOLE_MATERIAL_TOPIC = null // same sentinel the backend uses for "no fixed topic"

/**
 * Smart Study (Sprint 8-12). The interactive tutor described by the PRD:
 * choose a source material and topic, then repeat
 * explanation -> example -> question -> answer -> feedback for as many
 * concepts as the student wants, before ending the session.
 *
 * One self-contained page, same "own its whole state machine" approach
 * as QuizPage/FlashcardsPage. State machine:
 *   topics-loading -> setup -> loading -> active -> revealed -> [loading (next) | summary]
 *                        \-> error (retry re-issues the last request, not a dead end)
 *
 * Nothing about an in-progress session is persisted server-side (see
 * smart-study-service.js's file header) — only the session's completion
 * is logged, once, as a single study_activity row when the student ends
 * the session having answered at least one question. A student who
 * navigates away mid-session loses that session's progress and starts a
 * fresh one next time; this is a documented limitation, not a bug (see
 * SPRINT_8-12_REPORT.md).
 */
export function SmartStudyPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  // Sprint 8-21: optional deep link from a Learning Priority recommendation
  // (/materials/:id/smart-study?mode=examples) — reuses the exact
  // ?mode= convention chat.jsx already established for its own
  // Explain deep link, validated against the same EXPLANATION_MODES key
  // list the mode selector itself uses, so an unrecognized/stale value
  // is silently ignored rather than passed through. No topic-level deep
  // link exists — Learning Priorities is material-level data only (see
  // learning-priority.js's documented scope), so there's nothing real to
  // pass for topic; the "Whole material" default already covers this.
  const requestedMode = searchParams.get('mode')
  const initialMode = EXPLANATION_MODES.some((m) => m.key === requestedMode) ? requestedMode : 'simple'

  const [material, setMaterial] = React.useState(null)
  const [materialLoading, setMaterialLoading] = React.useState(true)
  const [materialError, setMaterialError] = React.useState(null)
  const [subjectName, setSubjectName] = React.useState(null)

  const [topics, setTopics] = React.useState([])
  const [topicsLoading, setTopicsLoading] = React.useState(true)

  const [mode, setMode] = React.useState(initialMode)
  const [selectedTopic, setSelectedTopic] = React.useState(WHOLE_MATERIAL_TOPIC)

  // setup | loading | active | revealed | error | summary
  const [stage, setStage] = React.useState('setup')
  const [error, setError] = React.useState(null)
  const [concept, setConcept] = React.useState(null)
  const [selectedAnswer, setSelectedAnswer] = React.useState(null)

  const [coveredConcepts, setCoveredConcepts] = React.useState([])
  const [conceptsCount, setConceptsCount] = React.useState(0)
  const [correctCount, setCorrectCount] = React.useState(0)
  // Tracks whether a concept has ever been requested this session, so
  // returning to the setup screen via "Choose Another Topic" (which
  // reuses this same screen) doesn't zero out progress from the topic
  // just finished — only the very first "Start Studying" click for a
  // brand-new session resets the running totals.
  const [sessionStarted, setSessionStarted] = React.useState(false)
  const [ending, setEnding] = React.useState(false)

  React.useEffect(() => {
    let cancelled = false
    materialsApi
      .getMaterial(id)
      .then(({ material: m }) => {
        if (cancelled) return
        setMaterial(m)
        if (m.subject_id) {
          subjectsApi
            .getSubject(m.subject_id)
            .then(({ subject }) => {
              if (!cancelled) setSubjectName(subject.name)
            })
            .catch(() => {})
        }
      })
      .catch((err) => {
        if (!cancelled) setMaterialError(err.message)
      })
      .finally(() => {
        if (!cancelled) setMaterialLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [id])

  React.useEffect(() => {
    let cancelled = false
    smartStudyApi
      .getTopics(id)
      .then((data) => {
        if (!cancelled) setTopics(data.topics)
      })
      .catch(() => {
        // A failed topic lookup shouldn't block Smart Study — it just
        // degrades to "whole material" only, the same fallback an empty
        // (no-notes-yet) response already produces.
        if (!cancelled) setTopics([])
      })
      .finally(() => {
        if (!cancelled) setTopicsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [id])

  const isReady = material?.processing_status === 'completed'

  async function requestConcept({ topic, covered }) {
    setStage('loading')
    setError(null)
    try {
      const data = await smartStudyApi.generateConcept({
        materialId: id,
        mode,
        topic,
        coveredConcepts: covered,
      })
      setConcept(data.concept)
      setSelectedAnswer(null)
      setStage('active')
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
      setStage('error')
    }
  }

  function handleStart() {
    if (!sessionStarted) {
      setCoveredConcepts([])
      setConceptsCount(0)
      setCorrectCount(0)
      setSessionStarted(true)
    }
    requestConcept({ topic: selectedTopic, covered: [] })
  }

  function handleRetry() {
    // Retries whatever the last request was: the initial concept if the
    // session hasn't produced one yet, otherwise the next one.
    requestConcept({ topic: selectedTopic, covered: coveredConcepts })
  }

  function handleCheckAnswer() {
    if (selectedAnswer === null) return
    setConceptsCount((n) => n + 1)
    if (selectedAnswer === concept.question.correctAnswer) setCorrectCount((n) => n + 1)
    setStage('revealed')
  }

  function handleNextConcept() {
    const nextCovered = [...coveredConcepts, concept.heading].slice(-15) // matches MAX_SMART_STUDY_COVERED_CONCEPTS server-side
    setCoveredConcepts(nextCovered)
    requestConcept({ topic: selectedTopic, covered: nextCovered })
  }

  function handleChooseAnotherTopic() {
    setConcept(null)
    setSelectedAnswer(null)
    setStage('setup')
  }

  async function handleEndSession() {
    setEnding(true)
    try {
      if (conceptsCount > 0) {
        await studyApi.logActivity({
          subjectId: material?.subject_id,
          materialId: id,
          activityType: 'study_session_completed',
          score: correctCount,
          scoreTotal: conceptsCount,
          itemCount: conceptsCount,
        })
      }
    } catch {
      // A failed log shouldn't trap the student on the summary screen —
      // same "fire and forget, never block the student" convention
      // study-api.js documents for every other activity log call site.
    } finally {
      setEnding(false)
      setStage('summary')
    }
  }

  function handleStudyAgain() {
    setConcept(null)
    setSelectedAnswer(null)
    setSessionStarted(false)
    setStage('setup')
  }

  return (
    <>
      <Topbar
        title={
          material?.original_filename
            ? `Smart Study: ${material.original_filename}${subjectName ? ` · ${subjectName}` : ''}`
            : 'Smart Study'
        }
      />
      <div className="mx-auto max-w-2xl space-y-6 p-6 md:p-8">
        <Link
          to={`/materials/${id}`}
          className="inline-flex items-center gap-1.5 text-sm text-ink-soft transition-colors hover:text-ink dark:text-fog dark:hover:text-paper"
        >
          <ArrowLeft className="h-4 w-4" /> Back to material
        </Link>

        {materialLoading ? (
          <p className="text-sm text-ink-soft dark:text-fog">Loading…</p>
        ) : materialError ? (
          <Card className="p-6 text-sm text-error dark:text-error">{materialError}</Card>
        ) : !isReady ? (
          <Card className="p-6 text-sm text-ink-soft dark:text-fog">
            This material is still being processed. Come back once it's finished to start Smart Study.
          </Card>
        ) : stage === 'setup' ? (
          <Card className="space-y-5 p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo/10 text-indigo">
                <GraduationCap className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="font-display text-lg">Smart Study</h2>
                <p className="text-sm text-ink-soft dark:text-fog">
                  An interactive walkthrough of {material.original_filename} — one concept at a time, with a
                  question to check your understanding after each one.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Explanation style</label>
              <ExplanationModeSelector mode={mode} onChange={setMode} />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Topic</label>
              {topicsLoading ? (
                <p className="text-sm text-ink-soft dark:text-fog">Loading topics…</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={selectedTopic === WHOLE_MATERIAL_TOPIC ? 'primary' : 'outline'}
                    size="sm"
                    onClick={() => setSelectedTopic(WHOLE_MATERIAL_TOPIC)}
                  >
                    Whole material
                  </Button>
                  {topics.map((topic) => (
                    <Button
                      key={topic}
                      variant={selectedTopic === topic ? 'primary' : 'outline'}
                      size="sm"
                      onClick={() => setSelectedTopic(topic)}
                    >
                      {topic}
                    </Button>
                  ))}
                </div>
              )}
              {!topicsLoading && topics.length === 0 && (
                <p className="text-xs text-ink-soft dark:text-fog">
                  Generate Notes for this material first to study it topic by topic — for now, Smart Study will
                  work through the material as a whole.
                </p>
              )}
            </div>

            <Button className="gap-1.5" onClick={handleStart}>
              <GraduationCap className="h-3.5 w-3.5" /> Start Studying
            </Button>
          </Card>
        ) : stage === 'loading' ? (
          <Card className="flex items-center gap-2 p-6 text-sm text-ink-soft dark:text-fog">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            StudyGen is preparing your next concept…
          </Card>
        ) : stage === 'error' ? (
          <Card className="space-y-3 p-6">
            <div className="flex items-start gap-2 rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={handleRetry}>
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </Button>
          </Card>
        ) : stage === 'summary' ? (
          <Card className="space-y-4 p-6 text-center">
            <h2 className="font-display text-2xl">Session complete</h2>
            {conceptsCount > 0 ? (
              <p className="text-sm text-ink-soft dark:text-fog">
                You covered {conceptsCount} concept{conceptsCount === 1 ? '' : 's'} and answered {correctCount}{' '}
                correctly.
              </p>
            ) : (
              <p className="text-sm text-ink-soft dark:text-fog">No concepts were completed this session.</p>
            )}
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <Button size="sm" className="gap-1.5" onClick={handleStudyAgain}>
                <GraduationCap className="h-3.5 w-3.5" /> Study again
              </Button>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate(`/materials/${id}`)}>
                <ArrowLeft className="h-3.5 w-3.5" /> Back to material
              </Button>
            </div>
          </Card>
        ) : (
          // stage 'active' or 'revealed'
          <div className="space-y-4">
            <Card className="space-y-1.5 p-4">
              <div className="flex items-center justify-between text-xs text-ink-soft dark:text-fog">
                <span>{selectedTopic ? `Topic: ${selectedTopic}` : 'Studying the whole material'}</span>
                <span>
                  {conceptsCount} concept{conceptsCount === 1 ? '' : 's'} covered
                </span>
              </div>
            </Card>

            <Card className="space-y-4 p-6">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-indigo">
                <Lightbulb className="h-3.5 w-3.5" />
                {concept.heading}
              </div>

              <p className="whitespace-pre-wrap text-sm leading-relaxed">{concept.explanation}</p>

              {concept.example && (
                <div className="rounded-lg bg-ink/5 p-4 dark:bg-paper/5">
                  <p className="mb-1 text-xs font-medium text-ink-soft dark:text-fog">Example</p>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{concept.example}</p>
                </div>
              )}

              <CitationList citations={concept.citations} />
            </Card>

            <Card className="space-y-4 p-6">
              <p className="text-base font-medium">{concept.question.question}</p>

              <div className="space-y-2">
                {concept.question.options.map((option, i) => {
                  const selected = selectedAnswer === i
                  const revealed = stage === 'revealed'
                  const isCorrectOption = i === concept.question.correctAnswer
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={revealed}
                      onClick={() => setSelectedAnswer(i)}
                      className={`w-full rounded-lg border px-4 py-3 text-left text-sm transition-colors ${
                        revealed
                          ? isCorrectOption
                            ? 'border-success bg-success/10 text-ink dark:text-paper'
                            : selected
                              ? 'border-error bg-error-soft text-ink dark:text-paper'
                              : 'border-ink/15 text-ink-soft dark:border-paper/15 dark:text-fog'
                          : selected
                            ? 'border-indigo bg-indigo/10 text-ink dark:text-paper'
                            : 'border-ink/15 hover:bg-ink/5 dark:border-paper/15 dark:hover:bg-paper/5'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        {revealed && isCorrectOption && <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />}
                        {revealed && selected && !isCorrectOption && <XCircle className="h-4 w-4 shrink-0 text-error" />}
                        {option}
                      </span>
                    </button>
                  )
                })}
              </div>

              {stage === 'revealed' && (
                <div className="space-y-2 border-t border-ink/10 pt-4 dark:border-paper/10">
                  <p className="text-sm text-ink-soft dark:text-fog">{concept.question.explanation}</p>
                  <CitationList citations={concept.question.citations} />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 pt-4 dark:border-paper/10">
                {stage === 'active' ? (
                  <>
                    <span />
                    <Button size="sm" disabled={selectedAnswer === null} onClick={handleCheckAnswer}>
                      Check Answer
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {selectedTopic ? (
                        <Button variant="outline" size="sm" className="gap-1.5" onClick={handleChooseAnotherTopic}>
                          <Layers className="h-3.5 w-3.5" /> Choose Another Topic
                        </Button>
                      ) : (
                        <Button size="sm" className="gap-1.5" onClick={handleNextConcept}>
                          Next Concept <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                    <Button variant="outline" size="sm" disabled={ending} onClick={handleEndSession}>
                      {ending ? 'Ending…' : 'End Session'}
                    </Button>
                  </>
                )}
              </div>
            </Card>
          </div>
        )}
      </div>
    </>
  )
}
