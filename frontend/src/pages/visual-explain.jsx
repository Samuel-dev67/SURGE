import * as React from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, Loader2, AlertCircle, RefreshCw, BookOpen, Sparkles, Info } from 'lucide-react'
import { Topbar } from '@/layouts/topbar'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { VisualDiagram } from '@/features/visual/components/visual-diagram'
import { VISUAL_TYPES } from '@/features/visual/visual-options'
import * as materialsApi from '@/features/materials/materials-api'
import * as subjectsApi from '@/features/subjects/subjects-api'
import * as studyApi from '@/features/study/study-api'
import * as smartStudyApi from '@/features/smart-study/smart-study-api'
import * as visualApi from '@/features/visual/visual-api'
import { cn } from '@/lib/utils'

/**
 * Small citation badge, matching QuizPage's/SmartStudyPage's/
 * MaterialSummary's CitationList — kept as its own copy for the same
 * reason those aren't shared/exported (see smart-study.jsx's own
 * comment on this): one more small caller didn't justify pulling it
 * into a shared location this sprint.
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

const WHOLE_MATERIAL_TOPIC = null // same sentinel Smart Study uses for "no fixed topic"

/**
 * Visual Learning (Sprint 8-15). Choose a visual type (and, optionally,
 * an existing Rich Notes topic to focus on) for a material, generate a
 * structured diagram grounded in that material, and view the result
 * with its citations. One self-contained page, same "own its whole
 * state machine" approach as SmartStudyPage/QuizPage. State machine:
 *   setup -> loading -> result
 *              \-> error (retry re-issues the last request, not a dead end)
 *
 * Nothing is persisted server-side beyond a single `visual_generated`
 * study_activity row logged on success (migration 0014) — same
 * "generated on demand" reasoning quiz-service.js/smart-study-service.js
 * document for their own output. Regenerate simply re-issues the same
 * request (Part 9's "allow Regenerate... do not persist every generated
 * diagram").
 */
export function VisualExplainPage() {
  const { id } = useParams()

  const [material, setMaterial] = React.useState(null)
  const [materialLoading, setMaterialLoading] = React.useState(true)
  const [materialError, setMaterialError] = React.useState(null)
  const [subjectName, setSubjectName] = React.useState(null)

  const [topics, setTopics] = React.useState([])
  const [topicsLoading, setTopicsLoading] = React.useState(true)

  const [visualType, setVisualType] = React.useState(VISUAL_TYPES[0].id)
  const [selectedTopic, setSelectedTopic] = React.useState(WHOLE_MATERIAL_TOPIC)

  // setup | loading | result | error
  const [stage, setStage] = React.useState('setup')
  const [error, setError] = React.useState(null)
  const [result, setResult] = React.useState(null) // { visual, truncated }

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
    // Reuses Smart Study's topic endpoint as-is (Rich Notes section
    // headings) — Visual Learning doesn't invent a second topic system,
    // matching Part 7's "reuse existing" guidance and Smart Study's own
    // precedent for the same underlying data.
    smartStudyApi
      .getTopics(id)
      .then((data) => {
        if (!cancelled) setTopics(data.topics)
      })
      .catch(() => {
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

  async function requestVisual() {
    setStage('loading')
    setError(null)
    try {
      const data = await visualApi.generateVisual({ materialId: id, visualType, topic: selectedTopic })
      setResult(data)
      setStage('result')
      studyApi
        .logActivity({ subjectId: material?.subject_id, materialId: id, activityType: 'visual_generated' })
        .catch(() => {})
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
      setStage('error')
    }
  }

  function handleChangeSetup() {
    setResult(null)
    setStage('setup')
  }

  const visual = result?.visual

  return (
    <>
      <Topbar
        title={
          material?.original_filename
            ? `Visual Explanation: ${material.original_filename}${subjectName ? ` · ${subjectName}` : ''}`
            : 'Visual Explanation'
        }
      />
      <div className="mx-auto max-w-3xl space-y-6 p-6 md:p-8">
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
            This material is still being processed. Come back once it's finished to generate a visual.
          </Card>
        ) : stage === 'setup' ? (
          <Card className="space-y-5 p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo/10 text-indigo">
                <Sparkles className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="font-display text-lg">Visual Explanation</h2>
                <p className="text-sm text-ink-soft dark:text-fog">
                  Turn {material.original_filename} into a diagram — grounded in the material, with the excerpts it drew
                  from.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Visual type</label>
              <div className="grid gap-2 sm:grid-cols-2">
                {VISUAL_TYPES.map((t) => {
                  const Icon = t.icon
                  const selected = visualType === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setVisualType(t.id)}
                      className={cn(
                        'flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors',
                        selected
                          ? 'border-indigo bg-indigo/10'
                          : 'border-ink/15 hover:bg-ink/5 dark:border-paper/15 dark:hover:bg-paper/5'
                      )}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-indigo" strokeWidth={1.75} />
                      <span>
                        <span className="block text-sm font-medium">{t.label}</span>
                        <span className="block text-xs text-ink-soft dark:text-fog">{t.description}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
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
                  Generate Notes for this material first to focus a visual on one topic — for now it'll cover the
                  material as a whole.
                </p>
              )}
            </div>

            <Button className="gap-1.5" onClick={requestVisual}>
              <Sparkles className="h-3.5 w-3.5" /> Generate Visual
            </Button>
          </Card>
        ) : stage === 'loading' ? (
          <Card className="flex items-center gap-2 p-6 text-sm text-ink-soft dark:text-fog">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            StudyGen is building your visual…
          </Card>
        ) : stage === 'error' ? (
          <Card className="space-y-3 p-6">
            <div className="flex items-start gap-2 rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" className="gap-1.5" onClick={requestVisual}>
                <RefreshCw className="h-3.5 w-3.5" /> Retry
              </Button>
              <Button variant="outline" size="sm" onClick={handleChangeSetup}>
                Change setup
              </Button>
            </div>
          </Card>
        ) : (
          // stage 'result'
          <div className="space-y-4">
            {visual.unsupported ? (
              <Card className="space-y-3 p-6">
                <div className="flex items-start gap-2 rounded-lg bg-ink/5 px-3 py-2 text-sm text-ink-soft dark:bg-paper/10 dark:text-fog">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{visual.explanation}</span>
                </div>
                <Button variant="outline" size="sm" onClick={handleChangeSetup}>
                  Try a different visual type
                </Button>
              </Card>
            ) : (
              <Card className="space-y-4 p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="font-display text-lg">{visual.title || 'Visual Explanation'}</h2>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" className="gap-1.5" onClick={requestVisual}>
                      <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleChangeSetup}>
                      Change setup
                    </Button>
                  </div>
                </div>

                <VisualDiagram visual={visual} />

                <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-soft dark:text-fog">
                  {visual.explanation}
                </p>

                <CitationList citations={visual.citations} />

                {result.truncated && (
                  <p className="text-xs text-ink-soft dark:text-fog">
                    This material is long — the visual is based on as much of it as fits in one AI request, not
                    necessarily the entire document.
                  </p>
                )}
              </Card>
            )}
          </div>
        )}
      </div>
    </>
  )
}
