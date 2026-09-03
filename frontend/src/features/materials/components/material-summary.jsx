import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Sparkles,
  Loader2,
  AlertCircle,
  BookOpen,
  RefreshCw,
  ListChecks,
  MessageSquare,
  HelpCircle,
  Layers,
  Lightbulb,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { MarkdownContent } from '@/features/chat/components/markdown-content'
import * as chatApi from '@/features/chat/chat-api'
import * as studyApi from '@/features/study/study-api'

/**
 * Small citation badge list, styled to match MessageBubble's CitationList
 * (features/chat/components/message-bubble.jsx) — kept as its own copy
 * rather than importing that one, since it isn't exported there and pulling
 * it out into a shared location wasn't necessary for one more caller.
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
 * Sprint 8-7: connects the summary to the rest of the study workflow —
 * once a summary exists, the obvious next steps (ask about it, quiz,
 * flashcards, explain) are one click away instead of requiring a trip
 * back to the material page's own action bar.
 */
function NextStepActions({ materialId, subjectId }) {
  const navigate = useNavigate()
  const actions = [
    { label: 'Ask about this', icon: MessageSquare, onClick: () => navigate(`/chat?subjectId=${subjectId}`) },
    {
      label: 'Generate Quiz',
      icon: HelpCircle,
      onClick: () => navigate(`/materials/${materialId}/quiz`),
    },
    {
      label: 'Generate Flashcards',
      icon: Layers,
      onClick: () => navigate(`/materials/${materialId}/flashcards`),
    },
    {
      label: 'Explain a concept',
      icon: Lightbulb,
      onClick: () => navigate(`/chat?subjectId=${subjectId}&mode=step-by-step`),
    },
  ]

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-ink/10 pt-4 dark:border-paper/10">
      {actions.map(({ label, icon: Icon, onClick }) => (
        <Button key={label} variant="outline" size="sm" className="gap-1.5" onClick={onClick}>
          <Icon className="h-3.5 w-3.5" /> {label}
        </Button>
      ))}
    </div>
  )
}

/**
 * Material Summary + Key Takeaways (Sprint 8-3). Self-contained: owns its
 * own trigger button, loading/error/empty/success states, and result
 * display, so the Material Viewer page just drops it in rather than
 * wiring up its own state machine for it. Replaces the Sprint 8-2
 * "Summarize" ComingSoonAction placeholder — this is that action, now
 * functional.
 *
 * Sprint 8-7: also logs a real `summary_generated` study_activity event
 * on success (used by Study Mode's checklist and the Study Progress
 * panel) and surfaces Summary → Study next-step actions once a summary
 * exists.
 */
export function MaterialSummary({ materialId, subjectId, ready }) {
  const [status, setStatus] = React.useState('idle') // idle | loading | success | error
  const [result, setResult] = React.useState(null)
  const [error, setError] = React.useState(null)

  async function handleGenerate() {
    setStatus('loading')
    setError(null)
    try {
      const data = await chatApi.summarizeMaterial(materialId)
      setResult(data)
      setStatus('success')
      studyApi.logActivity({ subjectId, materialId, activityType: 'summary_generated' }).catch(() => {})
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
      setStatus('error')
    }
  }

  return (
    <Card className="space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg">AI Summary</h2>
        {status !== 'idle' && status !== 'loading' && (
          <Button variant="outline" size="sm" className="gap-1.5" disabled={!ready} onClick={handleGenerate}>
            <RefreshCw className="h-3.5 w-3.5" /> Regenerate
          </Button>
        )}
      </div>

      {status === 'idle' && (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-ink-soft dark:text-fog">
            Generate an AI-written summary and key takeaways grounded in this material.
          </p>
          <Button variant="outline" size="sm" className="gap-1.5" disabled={!ready} onClick={handleGenerate}>
            <Sparkles className="h-3.5 w-3.5" /> Summarize
          </Button>
          {!ready && (
            <p className="text-xs text-ink-soft dark:text-fog">
              This file needs to finish processing before it can be summarized.
            </p>
          )}
        </div>
      )}

      {status === 'loading' && (
        <div className="flex items-center gap-2 rounded-lg bg-ink/5 px-3 py-2 text-sm text-ink-soft dark:bg-paper/10 dark:text-fog">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          Generating summary…
        </div>
      )}

      {status === 'error' && (
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={handleGenerate}>
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </Button>
        </div>
      )}

      {status === 'success' && result && (
        <div className="space-y-5">
          <MarkdownContent content={result.summary} />

          {result.keyTakeaways?.length > 0 && (
            <div className="space-y-2 border-t border-ink/10 pt-4 dark:border-paper/10">
              <h3 className="flex items-center gap-1.5 text-sm font-medium">
                <ListChecks className="h-4 w-4" /> Key Takeaways
              </h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft dark:text-fog">
                {result.keyTakeaways.map((point, i) => (
                  <li key={i}>{point}</li>
                ))}
              </ul>
            </div>
          )}

          <CitationList citations={result.citations} />

          {result.truncated && (
            <p className="text-xs text-ink-soft dark:text-fog">
              This material is long — the summary is based on as much of it as fits in one AI request, not
              necessarily the entire document.
            </p>
          )}

          <NextStepActions materialId={materialId} subjectId={subjectId} />
        </div>
      )}
    </Card>
  )
}
