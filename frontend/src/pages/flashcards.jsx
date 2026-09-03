import * as React from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Loader2,
  AlertCircle,
  RefreshCw,
  BookOpen,
  Sparkles,
  RotateCw,
  PartyPopper,
  Clock,
} from 'lucide-react'
import { Topbar } from '@/layouts/topbar'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import * as materialsApi from '@/features/materials/materials-api'
import * as chatApi from '@/features/chat/chat-api'
import * as subjectsApi from '@/features/subjects/subjects-api'
import * as studyApi from '@/features/study/study-api'
import * as flashcardsReviewApi from '@/features/flashcards/flashcards-review-api'
import { FLASHCARD_COUNT_OPTIONS, DEFAULT_FLASHCARD_COUNT } from '@/features/flashcards/flashcard-options'

/**
 * Sprint 8-21: FSRS Spaced Repetition. Student-facing rating labels/order
 * for reviewFlashcard() — values match ts-fsrs's Rating enum exactly
 * (see backend/src/services/study/fsrs-scheduler.js), never invented
 * here. Button variant per rating gives a quick visual "worse -> better"
 * gradient using this app's existing Button variants (Sprint 8-6 design
 * system) rather than introducing new one-off colors.
 */
const REVIEW_RATINGS = [
  { value: 1, label: 'Again', variant: 'destructive' },
  { value: 2, label: 'Hard', variant: 'outline' },
  { value: 3, label: 'Good', variant: 'primary' },
  { value: 4, label: 'Easy', variant: 'highlight' },
]

/**
 * Small citation badge, matching QuizPage's/MaterialSummary's CitationList
 * — kept as its own copy for the same reason those aren't shared/exported:
 * one more small caller didn't justify pulling it into a shared location
 * this sprint.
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
 * AI Flashcard Generator (Sprint 8-5). One self-contained page — mirrors
 * QuizPage's "own its whole state machine" approach. State machine:
 *   setup -> loading -> studying -> completed
 *                \-> error (retry returns to setup, not a dead end)
 *
 * Flip state and study progress live in plain React state for the
 * duration of the session and are never sent back to the server —
 * flashcards have no "score" to compute, just a deck to move through.
 */
export function FlashcardsPage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [material, setMaterial] = React.useState(null)
  const [materialLoading, setMaterialLoading] = React.useState(true)
  const [materialError, setMaterialError] = React.useState(null)
  const [subjectName, setSubjectName] = React.useState(null)

  const [stage, setStage] = React.useState('setup') // setup | loading | studying | completed | error
  const [flashcardCount, setFlashcardCount] = React.useState(DEFAULT_FLASHCARD_COUNT)
  const [error, setError] = React.useState(null)

  const [flashcards, setFlashcards] = React.useState([])
  const [currentIndex, setCurrentIndex] = React.useState(0)
  const [flipped, setFlipped] = React.useState(false)
  const [studiedCount, setStudiedCount] = React.useState(0)

  // Sprint 8-21: FSRS Spaced Repetition. Due-queue state is independent
  // of the ephemeral generate/study flow above — it reflects real
  // persisted cards, not the deck currently on screen.
  const [dueCount, setDueCount] = React.useState(null) // null = not loaded yet
  const [reviewQueue, setReviewQueue] = React.useState([])
  const [reviewIndex, setReviewIndex] = React.useState(0)
  const [reviewFlipped, setReviewFlipped] = React.useState(false)
  const [reviewedCount, setReviewedCount] = React.useState(0)
  const [reviewSubmitting, setReviewSubmitting] = React.useState(false)
  const [reviewError, setReviewError] = React.useState(null)
  const [loadingLabel, setLoadingLabel] = React.useState('Generating your flashcards…')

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

  const isReady = material?.processing_status === 'completed'

  /**
   * Sprint 8-21: refreshes the real due-card count for this material —
   * called after the material loads and again whenever a review session
   * finishes or new cards are persisted, so the setup screen's "Review
   * Due Cards" button always reflects actual stored scheduling data,
   * never a stale/guessed number.
   */
  const refreshDueCount = React.useCallback(() => {
    if (!id) return
    flashcardsReviewApi
      .getFlashcardStats({ materialId: id })
      .then((stats) => setDueCount(stats.dueCount))
      .catch(() => {}) // non-critical — setup screen just omits the review CTA if this fails
  }, [id])

  React.useEffect(() => {
    if (isReady) refreshDueCount()
  }, [isReady, refreshDueCount])

  async function handleGenerate() {
    setStage('loading')
    setLoadingLabel('Generating your flashcards…')
    setError(null)
    try {
      const data = await chatApi.generateFlashcards({ materialId: id, flashcardCount })
      setFlashcards(data.flashcards)
      setCurrentIndex(0)
      setFlipped(false)
      setStudiedCount(0)
      setStage('studying')

      // Sprint 8-21: persist the freshly-generated deck as real,
      // reviewable FSRS cards. Fire-and-forget — a persistence failure
      // must never block the existing ephemeral study flow the student
      // is already looking at; the backend also dedupes by question
      // text, so re-generating and re-persisting the same material is
      // always safe to call again.
      flashcardsReviewApi
        .saveFlashcards({ materialId: id, flashcards: data.flashcards })
        .then(refreshDueCount)
        .catch(() => {})
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
      setStage('error')
    }
  }

  /**
   * Sprint 8-21: starts a real FSRS review session — loads the genuine
   * due queue (never a randomly regenerated deck) and enters the
   * `reviewing` stage.
   */
  async function handleStartReview() {
    setStage('loading')
    setLoadingLabel('Loading your due cards…')
    setError(null)
    try {
      const data = await flashcardsReviewApi.getDueFlashcards({ materialId: id })
      setReviewQueue(data.cards)
      setReviewIndex(0)
      setReviewFlipped(false)
      setReviewedCount(0)
      setReviewError(null)
      setStage('reviewing')
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
      setStage('error')
    }
  }

  function flipReviewCard() {
    setReviewFlipped((f) => !f)
  }

  /**
   * Records one real FSRS review (persists it, updates scheduling state,
   * calculates the next due date) before advancing — a failed write
   * surfaces an inline error and leaves the student on the same card
   * rather than silently moving on and falsely implying the review was
   * saved.
   */
  async function handleRate(rating) {
    const card = reviewQueue[reviewIndex]
    if (!card || reviewSubmitting) return

    setReviewSubmitting(true)
    setReviewError(null)
    try {
      await flashcardsReviewApi.reviewFlashcard(card.id, rating)
      setReviewedCount((n) => n + 1)
      if (reviewIndex < reviewQueue.length - 1) {
        setReviewIndex((i) => i + 1)
        setReviewFlipped(false)
      } else {
        setStage('review-complete')
      }
    } catch (err) {
      setReviewError(err.message || 'Could not save that review. Please try again.')
    } finally {
      setReviewSubmitting(false)
    }
  }

  // Sprint 8-21: logs the real review-session-completed event once, when
  // the session actually ends with at least one real review recorded —
  // same "log on reaching the completion screen" convention as the
  // existing flashcard_session_completed effect below — and refreshes
  // the due count so the setup screen reflects the session's real result.
  React.useEffect(() => {
    if (stage !== 'review-complete' || reviewedCount === 0) return
    flashcardsReviewApi
      .logReviewSessionComplete({ subjectId: material?.subject_id, materialId: id, reviewedCount })
      .catch(() => {})
    refreshDueCount()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage])

  function flipCard() {
    setFlipped((f) => !f)
  }

  function goNext() {
    setStudiedCount((n) => Math.max(n, currentIndex + 1))
    if (currentIndex < flashcards.length - 1) {
      setCurrentIndex((i) => i + 1)
      setFlipped(false)
    } else {
      setStage('completed')
    }
  }

  function goPrevious() {
    if (currentIndex > 0) {
      setCurrentIndex((i) => i - 1)
      setFlipped(false)
    }
  }

  function handleRestartDeck() {
    setCurrentIndex(0)
    setFlipped(false)
    setStudiedCount(0)
    setStage('studying')
  }

  function handleGenerateAnother() {
    setFlashcards([])
    setCurrentIndex(0)
    setFlipped(false)
    setStudiedCount(0)
    setStage('setup')
  }

  const totalStudied = Math.max(studiedCount, stage === 'completed' ? flashcards.length : 0)

  // Sprint 8-7: log a REAL completion event (deck size = real card
  // count) every time the "completed" screen is reached, including
  // restarts of the same deck. Fire-and-forget: a logging failure
  // shouldn't block the student from seeing the completion screen.
  React.useEffect(() => {
    if (stage !== 'completed' || flashcards.length === 0) return
    studyApi
      .logActivity({
        subjectId: material?.subject_id,
        materialId: id,
        activityType: 'flashcard_session_completed',
        itemCount: flashcards.length,
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage])

  return (
    <>
      <Topbar
        title={
          material?.original_filename
            ? `Flashcards: ${material.original_filename}${subjectName ? ` · ${subjectName}` : ''}`
            : 'Flashcards'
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
            This material is still being processed. Come back once it's finished to generate flashcards.
          </Card>
        ) : stage === 'setup' ? (
          <>
            {dueCount !== null && dueCount > 0 && (
              <Card className="flex items-center justify-between gap-4 p-6">
                <div className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-5 w-5 shrink-0 text-attention" strokeWidth={1.5} />
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium">
                      {dueCount} card{dueCount === 1 ? '' : 's'} due for review
                    </p>
                    <p className="text-xs text-ink-soft dark:text-fog">
                      Scheduled by spaced repetition, based on your past reviews.
                    </p>
                  </div>
                </div>
                <Button size="sm" className="shrink-0" onClick={handleStartReview}>
                  Review Due Cards
                </Button>
              </Card>
            )}
            <Card className="space-y-5 p-6">
              <h2 className="font-display text-lg">Generate flashcards</h2>
              <p className="text-sm text-ink-soft dark:text-fog">
                A study deck grounded in {material.original_filename}.
              </p>

              <div className="space-y-2">
                <label className="text-sm font-medium">Number of flashcards</label>
                <div className="flex flex-wrap gap-2">
                  {FLASHCARD_COUNT_OPTIONS.map((n) => (
                    <Button
                      key={n}
                      variant={flashcardCount === n ? 'primary' : 'outline'}
                      size="sm"
                      onClick={() => setFlashcardCount(n)}
                    >
                      {n}
                    </Button>
                  ))}
                </div>
              </div>

              <Button className="gap-1.5" onClick={handleGenerate}>
                <Sparkles className="h-3.5 w-3.5" /> Generate Flashcards
              </Button>
            </Card>
          </>
        ) : stage === 'loading' ? (
          <Card className="flex items-center gap-2 p-6 text-sm text-ink-soft dark:text-fog">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            {loadingLabel}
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
        ) : stage === 'studying' ? (
          <Card className="space-y-5 p-6">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-ink-soft dark:text-fog">
                <span>
                  Card {currentIndex + 1} of {flashcards.length}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/10 dark:bg-paper/10">
                <div
                  className="h-full rounded-full bg-creative transition-all"
                  style={{ width: `${((currentIndex + 1) / flashcards.length) * 100}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={flipCard}
              className="flex min-h-[220px] w-full flex-col items-center justify-center gap-4 rounded-xl border border-ink/15 bg-paper-dim/40 px-6 py-10 text-center transition-colors hover:bg-paper-dim/60 dark:border-paper/15 dark:bg-charcoal-raised dark:hover:bg-charcoal-raised/70"
            >
              <span className="text-[11px] uppercase tracking-wide text-ink-soft dark:text-fog">
                {flipped ? 'Answer' : 'Question'}
              </span>
              <p className="text-base font-medium">
                {flipped ? flashcards[currentIndex].answer : flashcards[currentIndex].question}
              </p>
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-soft dark:text-fog">
                <RotateCw className="h-3.5 w-3.5" /> {flipped ? 'Flip back' : 'Show Answer'}
              </span>
            </button>

            {flipped && (
              <div className="pl-1">
                <CitationList citations={flashcards[currentIndex].citations} />
              </div>
            )}

            <div className="flex items-center justify-between border-t border-ink/10 pt-4 dark:border-paper/10">
              <Button variant="outline" size="sm" disabled={currentIndex === 0} onClick={goPrevious}>
                Previous
              </Button>
              <Button size="sm" onClick={goNext}>
                {currentIndex === flashcards.length - 1 ? 'Finish' : 'Next'}
              </Button>
            </div>
          </Card>
        ) : stage === 'reviewing' ? (
          <Card className="space-y-5 p-6">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-ink-soft dark:text-fog">
                <span>
                  Reviewing {reviewIndex + 1} of {reviewQueue.length} due
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/10 dark:bg-paper/10">
                <div
                  className="h-full rounded-full bg-attention transition-all"
                  style={{ width: `${((reviewIndex + 1) / reviewQueue.length) * 100}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={flipReviewCard}
              className="flex min-h-[220px] w-full flex-col items-center justify-center gap-4 rounded-xl border border-ink/15 bg-paper-dim/40 px-6 py-10 text-center transition-colors hover:bg-paper-dim/60 dark:border-paper/15 dark:bg-charcoal-raised dark:hover:bg-charcoal-raised/70"
            >
              <span className="text-[11px] uppercase tracking-wide text-ink-soft dark:text-fog">
                {reviewFlipped ? 'Answer' : 'Question'}
              </span>
              <p className="text-base font-medium">
                {reviewFlipped ? reviewQueue[reviewIndex].answer : reviewQueue[reviewIndex].question}
              </p>
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-soft dark:text-fog">
                <RotateCw className="h-3.5 w-3.5" /> {reviewFlipped ? 'Flip back' : 'Show Answer'}
              </span>
            </button>

            {reviewFlipped && (
              <div className="pl-1">
                <CitationList citations={reviewQueue[reviewIndex].citations} />
              </div>
            )}

            {reviewError && (
              <div className="flex items-start gap-2 rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{reviewError}</span>
              </div>
            )}

            <div className="space-y-2 border-t border-ink/10 pt-4 dark:border-paper/10">
              {!reviewFlipped ? (
                <p className="text-center text-xs text-ink-soft dark:text-fog">
                  Show the answer, then rate how well you remembered it.
                </p>
              ) : (
                <div className="flex items-center justify-center gap-2">
                  {REVIEW_RATINGS.map((r) => (
                    <Button
                      key={r.value}
                      variant={r.variant}
                      size="sm"
                      disabled={reviewSubmitting}
                      onClick={() => handleRate(r.value)}
                    >
                      {r.label}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          </Card>
        ) : stage === 'review-complete' ? (
          <Card className="space-y-4 p-6 text-center">
            <PartyPopper className="mx-auto h-8 w-8 text-attention" strokeWidth={1.5} />
            <h2 className="font-display text-2xl">Review complete</h2>
            <p className="text-sm text-ink-soft dark:text-fog">
              You reviewed {reviewedCount} card{reviewedCount === 1 ? '' : 's'}. Nice work — they'll come back
              when they're due again.
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => {
                  setStage('setup')
                  refreshDueCount()
                }}
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Flashcards
              </Button>
            </div>
          </Card>
        ) : (
          <Card className="space-y-4 p-6 text-center">
            <PartyPopper className="mx-auto h-8 w-8 text-creative" strokeWidth={1.5} />
            <h2 className="font-display text-2xl">Deck complete</h2>
            <p className="text-sm text-ink-soft dark:text-fog">
              You studied {totalStudied} / {flashcards.length} flashcards.
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <Button variant="outline" size="sm" className="gap-1.5" onClick={handleRestartDeck}>
                <RefreshCw className="h-3.5 w-3.5" /> Restart deck
              </Button>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={handleGenerateAnother}>
                <Sparkles className="h-3.5 w-3.5" /> Generate another
              </Button>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate(`/materials/${id}`)}>
                <ArrowLeft className="h-3.5 w-3.5" /> Back to material
              </Button>
            </div>
          </Card>
        )}
      </div>
    </>
  )
}
