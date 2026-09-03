import * as React from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Loader2,
  AlertCircle,
  RefreshCw,
  BookOpen,
  CheckCircle2,
  XCircle,
  Sparkles,
} from 'lucide-react'
import { Topbar } from '@/layouts/topbar'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import * as materialsApi from '@/features/materials/materials-api'
import * as chatApi from '@/features/chat/chat-api'
import * as subjectsApi from '@/features/subjects/subjects-api'
import * as studyApi from '@/features/study/study-api'
import { QUIZ_DIFFICULTIES, DEFAULT_QUIZ_QUESTION_COUNT } from '@/features/quiz/quiz-options'

/**
 * Small citation badge, matching MaterialSummary's CitationList
 * (features/materials/components/material-summary.jsx) — kept as its own
 * copy for the same reason that one isn't shared/exported: one more small
 * caller didn't justify pulling it into a shared location this sprint.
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

/**
 * AI Quiz Generator (Sprint 8-4). One self-contained page — mirrors
 * MaterialSummary's "own its whole state machine" approach rather than
 * splitting setup/active/results into separate routed pages, since a quiz
 * attempt is fundamentally one continuous flow. State machine:
 *   setup -> loading -> active -> results
 *                \-> error (retry returns to setup, not a dead end)
 *
 * Answers live in plain React state for the duration of the attempt and
 * are never sent back to the server — scoring happens entirely client-side
 * against the correctAnswer index the backend already validated (see
 * quiz-service.js's validateQuestion), per the sprint brief's "do not send
 * the user's answers back to Gemini just to calculate a score."
 */
export function QuizPage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [material, setMaterial] = React.useState(null)
  const [materialLoading, setMaterialLoading] = React.useState(true)
  const [materialError, setMaterialError] = React.useState(null)
  const [subjectName, setSubjectName] = React.useState(null)

  const [stage, setStage] = React.useState('setup') // setup | loading | active | results | error
  const [questionCount, setQuestionCount] = React.useState(DEFAULT_QUIZ_QUESTION_COUNT)
  const [difficulty, setDifficulty] = React.useState('medium')
  const [error, setError] = React.useState(null)

  const [questions, setQuestions] = React.useState([])
  const [currentIndex, setCurrentIndex] = React.useState(0)
  const [answers, setAnswers] = React.useState({}) // { [questionIndex]: selectedOptionIndex }

  React.useEffect(() => {
    let cancelled = false
    materialsApi
      .getMaterial(id)
      .then(({ material: m }) => {
        if (cancelled) return
        setMaterial(m)
        // Best-effort context label ("Machine Learning — Unit 2") — a
        // failed lookup just leaves the header without a subject name
        // rather than blocking the quiz itself.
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

  const isReady = material?.processing_status === 'completed'

  async function handleGenerate() {
    setStage('loading')
    setError(null)
    try {
      const data = await chatApi.generateQuiz({ materialId: id, questionCount, difficulty })
      setQuestions(data.questions)
      setCurrentIndex(0)
      setAnswers({})
      setStage('active')
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
      setStage('error')
    }
  }

  function selectAnswer(optionIndex) {
    setAnswers((prev) => ({ ...prev, [currentIndex]: optionIndex }))
  }

  function goNext() {
    if (currentIndex < questions.length - 1) setCurrentIndex((i) => i + 1)
    else setStage('results')
  }

  function goPrevious() {
    if (currentIndex > 0) setCurrentIndex((i) => i - 1)
  }

  function handleRetrySameQuiz() {
    setCurrentIndex(0)
    setAnswers({})
    setStage('active')
  }

  function handleGenerateAnother() {
    setQuestions([])
    setCurrentIndex(0)
    setAnswers({})
    setStage('setup')
  }

  const correctCount = questions.reduce((sum, q, i) => sum + (answers[i] === q.correctAnswer ? 1 : 0), 0)
  const scorePercent = questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0

  // Sprint 8-7: log the REAL score every time a results screen is
  // reached (including retries — each attempt is a genuine event), so
  // "quizzes completed" and Study Mode's checklist reflect real history.
  // Fire-and-forget: a logging failure shouldn't block the student from
  // seeing their results.
  React.useEffect(() => {
    if (stage !== 'results' || questions.length === 0) return
    studyApi
      .logActivity({
        subjectId: material?.subject_id,
        materialId: id,
        activityType: 'quiz_completed',
        score: correctCount,
        scoreTotal: questions.length,
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage])

  return (
    <>
      <Topbar
        title={
          material?.original_filename
            ? `Quiz: ${material.original_filename}${subjectName ? ` · ${subjectName}` : ''}`
            : 'Quiz'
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
            This material is still being processed. Come back once it's finished to generate a quiz.
          </Card>
        ) : stage === 'setup' ? (
          <Card className="space-y-5 p-6">
            <h2 className="font-display text-lg">Generate a quiz</h2>
            <p className="text-sm text-ink-soft dark:text-fog">
              A multiple-choice quiz grounded in {material.original_filename}.
            </p>

            <div className="space-y-2">
              <label className="text-sm font-medium">Number of questions</label>
              <div className="flex flex-wrap gap-2">
                {[5, 10, 15, 20].map((n) => (
                  <Button
                    key={n}
                    variant={questionCount === n ? 'primary' : 'outline'}
                    size="sm"
                    onClick={() => setQuestionCount(n)}
                  >
                    {n}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Difficulty</label>
              <div className="flex flex-wrap gap-2">
                {QUIZ_DIFFICULTIES.map((d) => (
                  <Button
                    key={d}
                    variant={difficulty === d ? 'primary' : 'outline'}
                    size="sm"
                    className="capitalize"
                    onClick={() => setDifficulty(d)}
                  >
                    {d}
                  </Button>
                ))}
              </div>
            </div>

            <Button className="gap-1.5" onClick={handleGenerate}>
              <Sparkles className="h-3.5 w-3.5" /> Generate Quiz
            </Button>
          </Card>
        ) : stage === 'loading' ? (
          <Card className="flex items-center gap-2 p-6 text-sm text-ink-soft dark:text-fog">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            Generating your quiz…
          </Card>
        ) : stage === 'error' ? (
          <Card className="space-y-3 p-6">
            <div className="flex items-start gap-2 rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={handleGenerate}>
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </Button>
          </Card>
        ) : stage === 'active' ? (
          <Card className="space-y-5 p-6">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-ink-soft dark:text-fog">
                <span>
                  Question {currentIndex + 1} of {questions.length}
                </span>
                <span className="capitalize">{difficulty}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/10 dark:bg-paper/10">
                <div
                  className="h-full rounded-full bg-indigo transition-all"
                  style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
                />
              </div>
            </div>

            <p className="text-base font-medium">{questions[currentIndex].question}</p>

            <div className="space-y-2">
              {questions[currentIndex].options.map((option, i) => {
                const selected = answers[currentIndex] === i
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => selectAnswer(i)}
                    className={`w-full rounded-lg border px-4 py-3 text-left text-sm transition-colors ${
                      selected
                        ? 'border-indigo bg-indigo/10 text-ink dark:text-paper'
                        : 'border-ink/15 hover:bg-ink/5 dark:border-paper/15 dark:hover:bg-paper/5'
                    }`}
                  >
                    {option}
                  </button>
                )
              })}
            </div>

            <div className="flex items-center justify-between border-t border-ink/10 pt-4 dark:border-paper/10">
              <Button variant="outline" size="sm" disabled={currentIndex === 0} onClick={goPrevious}>
                Previous
              </Button>
              <Button size="sm" disabled={answers[currentIndex] === undefined} onClick={goNext}>
                {currentIndex === questions.length - 1 ? 'Finish' : 'Next'}
              </Button>
            </div>
          </Card>
        ) : (
          <div className="space-y-4">
            <Card className="space-y-2 p-6 text-center">
              <h2 className="font-display text-2xl">
                {correctCount} / {questions.length}
              </h2>
              <p className="text-sm text-ink-soft dark:text-fog">{scorePercent}% correct</p>
              <div className="flex justify-center gap-2 pt-2">
                <Button variant="outline" size="sm" className="gap-1.5" onClick={handleRetrySameQuiz}>
                  <RefreshCw className="h-3.5 w-3.5" /> Retry this quiz
                </Button>
                <Button variant="outline" size="sm" className="gap-1.5" onClick={handleGenerateAnother}>
                  <Sparkles className="h-3.5 w-3.5" /> Generate another
                </Button>
                <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate(`/materials/${id}`)}>
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to material
                </Button>
              </div>
            </Card>

            {questions.map((q, i) => {
              const userAnswer = answers[i]
              const isCorrect = userAnswer === q.correctAnswer
              return (
                <Card key={i} className="space-y-3 p-5">
                  <div className="flex items-start gap-2">
                    {isCorrect ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success dark:text-success" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-error dark:text-error" />
                    )}
                    <p className="text-sm font-medium">
                      {i + 1}. {q.question}
                    </p>
                  </div>

                  <ul className="space-y-1 pl-6 text-sm">
                    {q.options.map((option, oi) => (
                      <li
                        key={oi}
                        className={
                          oi === q.correctAnswer
                            ? 'font-medium text-success dark:text-success'
                            : oi === userAnswer
                              ? 'text-error dark:text-error'
                              : 'text-ink-soft dark:text-fog'
                        }
                      >
                        {option}
                        {oi === q.correctAnswer ? ' (correct)' : oi === userAnswer ? ' (your answer)' : ''}
                      </li>
                    ))}
                  </ul>

                  <p className="pl-6 text-sm text-ink-soft dark:text-fog">{q.explanation}</p>
                  <div className="pl-6">
                    <CitationList citations={q.citations} />
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
}
