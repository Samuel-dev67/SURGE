import * as React from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  ArrowLeft,
  FileQuestion,
  RefreshCw,
  Trash2,
  MessageSquare,
  Lightbulb,
  HelpCircle,
  Layers,
  Sparkles,
  NotebookText,
  GraduationCap,
  Waypoints,
  Loader2,
  AlertCircle,
  Clock,
  ExternalLink,
} from 'lucide-react'
import { getLearningPriorityConfig, getRecommendationAction, ACCENT_CLASSES } from '@/features/progress/learning-priority-options'
import { Topbar } from '@/layouts/topbar'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { FileTypeBadge } from '@/features/materials/components/file-type-badge'
import { DeleteMaterialDialog } from '@/features/materials/components/delete-material-dialog'
import { MaterialSummary } from '@/features/materials/components/material-summary'
import { StudyModeCard } from '@/features/study/components/study-mode-card'
import { getMaterialDisplayIcon, formatFileSize } from '@/features/materials/material-options'
import * as materialsApi from '@/features/materials/materials-api'
import * as subjectsApi from '@/features/subjects/subjects-api'
import * as studyApi from '@/features/study/study-api'
import { getSubjectIcon } from '@/features/subjects/subject-options'
import { formatRelativeTime } from '@/lib/utils'

// Preview is a lightweight text excerpt, not a document renderer (see
// Sprint 8-2 scope) — capped well below what extracted_text can hold so
// the page never has to render tens of thousands of characters at once.
const PREVIEW_CHAR_LIMIT = 4000

/**
 * Same processing_status vocabulary as MaterialCard's ProcessingStatus
 * (Sprint 7A), just laid out for a full page rather than an inline
 * badge — not a second status system.
 */
function formatDuration(totalSeconds) {
  if (!totalSeconds || totalSeconds <= 0) return null
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = Math.floor(totalSeconds % 60)
  const pad = (n) => String(n).padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`
}

/**
 * Sprint 8-18: YouTube Sources. Only ever renders fields that were
 * actually returned by youtube-source-service.js (see
 * materials-service.js's createYoutubeMaterial) — never fabricates a
 * channel name or duration that wasn't genuinely available for this
 * video. `source_metadata` can legitimately have null fields, which is
 * why every piece here is independently optional.
 */
function YoutubeSourceInfo({ metadata, url }) {
  const duration = formatDuration(metadata?.duration_seconds)
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-xs text-ink-soft dark:text-fog">
      {metadata?.author && <span>{metadata.author}</span>}
      {metadata?.author && duration && <span>·</span>}
      {duration && <span>{duration}</span>}
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-focus hover:underline"
        >
          <ExternalLink className="h-3 w-3" /> Watch on YouTube
        </a>
      )}
    </div>
  )
}

/**
 * Sprint 8-19: Audio + Transcription. Same optional-field discipline as
 * YoutubeSourceInfo above — duration comes from transcription-service.js
 * (the real decoded audio length), never fabricated. No external link
 * (unlike YouTube, there's no source URL — the audio file itself is the
 * material, downloadable via the existing download button).
 */
function AudioSourceInfo({ metadata }) {
  const duration = formatDuration(metadata?.duration_seconds)
  if (!duration) return null
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-xs text-ink-soft dark:text-fog">
      <span>{duration}</span>
      {metadata?.transcript_truncated && (
        <>
          <span>·</span>
          <span>Transcript truncated (very long recording)</span>
        </>
      )}
    </div>
  )
}

/**
 * `sourceType` only changes the label text for the 'processing' state —
 * still the exact same processing_status vocabulary
 * (pending/processing/completed/failed), not a second status system.
 * Transcription is genuinely the slowest step for an audio material, so
 * a more specific label here is a real UX improvement, not just cosmetic.
 */
function ProcessingBanner({ status, error, sourceType }) {
  if (status === 'pending') {
    return (
      <div className="flex items-center gap-2 rounded-lg bg-ink/5 px-3 py-2 text-sm text-ink-soft dark:bg-paper/10 dark:text-fog">
        <Clock className="h-4 w-4 shrink-0" />
        Queued for processing.
      </div>
    )
  }
  if (status === 'processing') {
    return (
      <div className="flex items-center gap-2 rounded-lg bg-ink/5 px-3 py-2 text-sm text-ink-soft dark:bg-paper/10 dark:text-fog">
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
        {sourceType === 'audio' ? 'Transcribing this recording…' : 'Processing this file…'}
      </div>
    )
  }
  if (status === 'failed') {
    return (
      <div className="flex items-start gap-2 rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{error || "Couldn't process this file."}</span>
      </div>
    )
  }
  return null
}

export function MaterialDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [material, setMaterial] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [notFound, setNotFound] = React.useState(false)
  const [error, setError] = React.useState(null)
  const [subject, setSubject] = React.useState(null)

  const [reprocessing, setReprocessing] = React.useState(false)
  const [reprocessError, setReprocessError] = React.useState(null)
  const [deleteOpen, setDeleteOpen] = React.useState(false)

  // Sprint 8-20 — Learning Intelligence's contextual "Recommended next"
  // hint. Best-effort and silent on failure/empty (see RecommendedNextHint
  // below) — a missing recommendation for one material is never an error
  // state on this page, unlike the account-wide cards on Dashboard/Progress.
  const [priority, setPriority] = React.useState(null)
  const [priorityLoading, setPriorityLoading] = React.useState(true)

  const loadMaterial = React.useCallback(() => {
    setLoading(true)
    setNotFound(false)
    setError(null)
    return materialsApi
      .getMaterial(id)
      .then((data) => {
        setMaterial(data.material)
        if (data.material.subject_id) {
          subjectsApi
            .getSubject(data.material.subject_id)
            .then((d) => setSubject(d.subject))
            .catch(() => {})
        }
      })
      .catch((err) => {
        // getMaterial() (materials-service.js) returns the same 404 +
        // message whether the material doesn't exist or belongs to
        // another user — ownership is enforced server-side by scoping
        // the query to req.user.id, never by anything the client sends.
        // Both cases collapse to the same clean not-found state here,
        // by design: this page can't distinguish "wrong id" from "not
        // yours", and shouldn't try to.
        if (err.message === 'Material not found.') {
          setNotFound(true)
        } else {
          setError(err.message)
        }
      })
      .finally(() => setLoading(false))
  }, [id])

  React.useEffect(() => {
    loadMaterial()
  }, [loadMaterial])

  // Sprint 8-7: logs the real "student opened this material" event that
  // backs Continue Studying and Study Mode's recency data. Once per
  // mount, regardless of processing status (opening the page is the
  // signal, not whether it happened to be ready yet). Fire-and-forget —
  // a logging failure should never block the page itself.
  React.useEffect(() => {
    if (!material) return
    studyApi
      .logActivity({ subjectId: material.subject_id, materialId: material.id, activityType: 'material_viewed' })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [material?.id])

  // Sprint 8-20 — one material, scoped via ?materialId= (see
  // getLearningPriorities()'s materialId filter). Silent on failure: this
  // is a small contextual hint, not a card with its own error state.
  React.useEffect(() => {
    if (!material) return
    let cancelled = false
    setPriorityLoading(true)
    studyApi
      .getLearningPriorities({ materialId: material.id, limit: 1 })
      .then((data) => {
        if (!cancelled) setPriority(data.items?.[0] || null)
      })
      .catch(() => {
        if (!cancelled) setPriority(null)
      })
      .finally(() => {
        if (!cancelled) setPriorityLoading(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [material?.id])

  async function handleReprocess() {
    setReprocessing(true)
    setReprocessError(null)
    try {
      const { material: updated } = await materialsApi.processMaterial(id)
      setMaterial(updated)
    } catch (err) {
      setReprocessError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setReprocessing(false)
    }
  }

  async function handleDelete() {
    await materialsApi.deleteMaterial(id)
    navigate(material?.subject_id ? `/subjects/${material.subject_id}` : '/subjects', { replace: true })
  }

  const isReady = material?.processing_status === 'completed'
  const Icon = material ? getMaterialDisplayIcon(material) : FileQuestion

  return (
    <>
      <Topbar title={material?.original_filename || 'Material'} />
      <div className="space-y-6 p-6 md:p-8">
        <Link
          to={material?.subject_id ? `/subjects/${material.subject_id}` : '/subjects'}
          className="inline-flex items-center gap-1.5 text-sm text-ink-soft transition-colors hover:text-ink dark:text-fog dark:hover:text-paper"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>

        {loading ? (
          <p className="text-sm text-ink-soft dark:text-fog">Loading…</p>
        ) : notFound ? (
          <Card className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <FileQuestion className="h-8 w-8 text-ink-soft dark:text-fog" strokeWidth={1.5} />
            <p className="text-sm font-medium">Material not found</p>
            <p className="max-w-xs text-sm text-ink-soft dark:text-fog">
              This file doesn't exist, or isn't available to your account.
            </p>
            <Button variant="outline" size="sm" className="mt-2" onClick={() => navigate('/subjects')}>
              Back to subjects
            </Button>
          </Card>
        ) : error ? (
          <p className="text-sm text-error dark:text-error">Couldn't load this material: {error}</p>
        ) : (
          <>
            <Card className="space-y-5 p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo/10 text-indigo">
                    <Icon className="h-6 w-6" strokeWidth={1.75} />
                  </div>
                  <div>
                    <h1 className="break-words font-display text-xl">{material.original_filename}</h1>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-xs text-ink-soft dark:text-fog">
                      <FileTypeBadge mimeType={material.mime_type} sourceType={material.source_type} />
                      <span>{formatFileSize(material.file_size)}</span>
                      <span>·</span>
                      <span>Uploaded {formatRelativeTime(material.created_at)}</span>
                      {subject && (
                        <>
                          <span>·</span>
                          <Link
                            to={`/subjects/${subject.id}`}
                            className="inline-flex items-center gap-1 text-focus hover:underline"
                          >
                            <SubjectBadgeIcon subject={subject} />
                            {subject.name}
                          </Link>
                        </>
                      )}
                    </div>
                    {material.source_type === 'youtube' && (
                      <YoutubeSourceInfo metadata={material.source_metadata} url={material.source_url} />
                    )}
                    {material.source_type === 'audio' && <AudioSourceInfo metadata={material.source_metadata} />}
                  </div>
                </div>
              </div>

              <ProcessingBanner
                status={material.processing_status}
                error={material.processing_error}
                sourceType={material.source_type}
              />

              <div className="flex flex-wrap items-center gap-2 border-t border-ink/10 pt-4 dark:border-paper/10">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={!isReady}
                  onClick={() => document.getElementById('summary')?.scrollIntoView({ behavior: 'smooth' })}
                >
                  <Sparkles className="h-3.5 w-3.5" /> Summarize
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={!isReady}
                  onClick={() => navigate(`/chat?subjectId=${material.subject_id}`)}
                >
                  <MessageSquare className="h-3.5 w-3.5" /> Chat About This
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={!isReady}
                  onClick={() => navigate(`/chat?subjectId=${material.subject_id}&mode=step-by-step`)}
                >
                  <Lightbulb className="h-3.5 w-3.5" /> Explain
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={!isReady}
                  onClick={() => navigate(`/materials/${material.id}/smart-study`)}
                >
                  <GraduationCap className="h-3.5 w-3.5" /> Smart Study
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={!isReady}
                  onClick={() => navigate(`/materials/${material.id}/quiz`)}
                >
                  <HelpCircle className="h-3.5 w-3.5" /> Generate Quiz
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={!isReady}
                  onClick={() => navigate(`/materials/${material.id}/flashcards`)}
                >
                  <Layers className="h-3.5 w-3.5" /> Generate Flashcards
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={!isReady}
                  onClick={() => navigate(`/materials/${material.id}/notes`)}
                >
                  <NotebookText className="h-3.5 w-3.5" /> Notes
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={!isReady}
                  onClick={() => navigate(`/materials/${material.id}/visual`)}
                >
                  <Waypoints className="h-3.5 w-3.5" /> Visual Explain
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={reprocessing || material.processing_status === 'processing'}
                  onClick={handleReprocess}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${reprocessing ? 'animate-spin' : ''}`} />
                  {reprocessing ? 'Reprocessing…' : 'Reprocess'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 border-error/30 text-error hover:bg-error-soft dark:border-error/40 dark:text-error dark:hover:bg-error/15"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </Button>
              </div>

              {reprocessError && (
                <p className="text-sm text-error dark:text-error">Couldn't reprocess: {reprocessError}</p>
              )}
              {!isReady && (
                <p className="text-xs text-ink-soft dark:text-fog">
                  Chat, Explain, Summarize, Smart Study, Generate Quiz, Generate Flashcards, and Visual Explain need
                  this file to finish processing first.
                </p>
              )}
            </Card>

            <RecommendedNextHint priority={priority} loading={priorityLoading} />

            <StudyModeCard
              materialId={material.id}
              subjectId={material.subject_id}
              isReady={isReady}
              onSummarizeClick={() => document.getElementById('summary')?.scrollIntoView({ behavior: 'smooth' })}
            />

            <div id="summary">
              <MaterialSummary materialId={material.id} subjectId={material.subject_id} ready={isReady} />
            </div>

            <Card className="p-6">
              <h2 className="font-display text-lg">Content preview</h2>
              <div className="mt-3">
                {material.processing_status !== 'completed' ? (
                  <p className="text-sm text-ink-soft dark:text-fog">
                    A preview will appear here once this file finishes processing.
                  </p>
                ) : material.extracted_text?.trim() ? (
                  <div className="max-h-96 overflow-y-auto rounded-lg bg-ink/5 p-4 dark:bg-paper/5">
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-soft dark:text-fog">
                      {material.extracted_text.slice(0, PREVIEW_CHAR_LIMIT)}
                      {material.extracted_text.length > PREVIEW_CHAR_LIMIT ? '…' : ''}
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-ink-soft dark:text-fog">
                    No readable text was found in this file.
                  </p>
                )}
              </div>
            </Card>
          </>
        )}
      </div>

      {material && (
        <DeleteMaterialDialog
          open={deleteOpen}
          onClose={() => setDeleteOpen(false)}
          onConfirm={handleDelete}
          fileName={material.original_filename}
        />
      )}
    </>
  )
}

/**
 * Sprint 8-20 — Learning Intelligence's Material Detail placement (brief:
 * "Recommended next: Quiz" / "Review this material" — don't clutter the
 * page). Renders nothing at all while loading and nothing at all if this
 * material has no real flagged signal — no fabricated "you're doing
 * great!" filler, per the sprint's data rule.
 */
function RecommendedNextHint({ priority, loading }) {
  if (loading || !priority) return null
  const config = getLearningPriorityConfig(priority.type)
  const Icon = config.icon
  // Sprint 8-21: this material's own recommendation (if any) now carries
  // a real action — Smart Study/Quiz/Flashcards, per the reason it was
  // flagged for — instead of only ever being descriptive text on a page
  // the student is already on. See getRecommendationAction().
  const action = getRecommendationAction(priority)
  return (
    <div className="flex items-center gap-3 rounded-xl border border-ink/10 bg-ink/[0.02] p-3.5 dark:border-paper/10 dark:bg-paper/[0.02]">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${ACCENT_CLASSES[config.accent]}`}>
        <Icon className="h-4 w-4" strokeWidth={1.75} />
      </span>
      <p className="min-w-0 flex-1 text-sm text-ink-soft dark:text-fog">
        <span className="font-medium text-ink dark:text-paper">Recommended: </span>
        {priority.reason}
      </p>
      {action.to !== '#' && (
        <Link
          to={action.to}
          className="shrink-0 rounded-lg bg-indigo px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo/90"
        >
          {action.label}
        </Link>
      )}
    </div>
  )
}

function SubjectBadgeIcon({ subject }) {
  const Icon = getSubjectIcon(subject.icon)
  return <Icon className="h-3 w-3" style={{ color: subject.color || '#5B6EF5' }} strokeWidth={2} />
}
