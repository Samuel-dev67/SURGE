import * as React from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Topbar } from '@/layouts/topbar'
import { Card } from '@/components/ui/card'
import * as materialsApi from '@/features/materials/materials-api'
import * as subjectsApi from '@/features/subjects/subjects-api'
import { NotesEditor } from '@/features/notes/components/notes-editor'

/**
 * Rich Notes page (Sprint 8-11). Same material-loading/header shell as
 * QuizPage/FlashcardsPage (`/materials/:id/...`, load the material for
 * its filename/subject/processing-status, then hand off to a feature
 * component that owns everything past that) — the notes-specific state
 * machine (loading/empty/ready/error, generate/save/regenerate) lives
 * entirely inside NotesEditor, not here.
 */
export function NotesPage() {
  const { id } = useParams()

  const [material, setMaterial] = React.useState(null)
  const [materialLoading, setMaterialLoading] = React.useState(true)
  const [materialError, setMaterialError] = React.useState(null)
  const [subjectName, setSubjectName] = React.useState(null)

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

  return (
    <>
      <Topbar
        title={
          material?.original_filename
            ? `Notes: ${material.original_filename}${subjectName ? ` · ${subjectName}` : ''}`
            : 'Notes'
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
            This material is still being processed. Come back once it's finished to generate notes.
          </Card>
        ) : (
          <NotesEditor materialId={id} ready={isReady} />
        )}
      </div>
    </>
  )
}
