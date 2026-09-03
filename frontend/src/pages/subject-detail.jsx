import * as React from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Pencil, Trash2, FileText, UploadCloud, Video, Mic, MessageSquare, HelpCircle, Layers, ArrowRight } from 'lucide-react'
import { Topbar } from '@/layouts/topbar'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { SubjectDialog } from '@/features/subjects/components/subject-dialog'
import { DeleteSubjectDialog } from '@/features/subjects/components/delete-subject-dialog'
import { UploadDialog } from '@/features/materials/components/upload-dialog'
import { AddYoutubeDialog } from '@/features/materials/components/add-youtube-dialog'
import { UploadAudioDialog } from '@/features/materials/components/upload-audio-dialog'
import { MaterialGrid } from '@/features/materials/components/material-grid'
import { RenameMaterialDialog } from '@/features/materials/components/rename-material-dialog'
import { DeleteMaterialDialog } from '@/features/materials/components/delete-material-dialog'
import * as subjectsApi from '@/features/subjects/subjects-api'
import * as materialsApi from '@/features/materials/materials-api'
import * as studyApi from '@/features/study/study-api'
import { getSubjectIcon } from '@/features/subjects/subject-options'
import { formatRelativeTime } from '@/lib/utils'

export function SubjectDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [subject, setSubject] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState(null)
  const [editOpen, setEditOpen] = React.useState(false)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const [uploadOpen, setUploadOpen] = React.useState(false)
  const [youtubeOpen, setYoutubeOpen] = React.useState(false)
  const [audioOpen, setAudioOpen] = React.useState(false)
  const [materials, setMaterials] = React.useState([])
  const [materialsLoading, setMaterialsLoading] = React.useState(true)
  const [materialsError, setMaterialsError] = React.useState(null)
  const [renamingMaterial, setRenamingMaterial] = React.useState(null)
  const [deletingMaterial, setDeletingMaterial] = React.useState(null)
  const [recentActivity, setRecentActivity] = React.useState([])
  const [recentActivityLoading, setRecentActivityLoading] = React.useState(true)

  React.useEffect(() => {
    subjectsApi
      .getSubject(id)
      .then((data) => setSubject(data.subject))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [id])

  React.useEffect(() => {
    setMaterialsLoading(true)
    materialsApi
      .listMaterials(id)
      .then((data) => setMaterials(data.materials))
      .catch((err) => setMaterialsError(err.message))
      .finally(() => setMaterialsLoading(false))
  }, [id])

  // Sprint 8-7 — real "continue studying this subject" data, scoped to
  // just this subject via the same study_activity log the dashboard
  // uses. Best-effort: an older backend without this route, or a
  // subject with no study history yet, just means no "Continue
  // studying" card below, not an error.
  React.useEffect(() => {
    setRecentActivityLoading(true)
    studyApi
      .getRecentActivity({ subjectId: id, limit: 1 })
      .then((data) => setRecentActivity(data.items))
      .catch(() => setRecentActivity([]))
      .finally(() => setRecentActivityLoading(false))
  }, [id])

  async function handleUpdate(payload) {
    const { subject: updated } = await subjectsApi.updateSubject(id, payload)
    setSubject(updated)
  }

  async function handleDelete() {
    await subjectsApi.deleteSubject(id)
    navigate('/subjects', { replace: true })
  }

  function handleUploaded(material) {
    // Optimistic — the upload response already includes the full row, so
    // there's no need to refetch the list for it to "automatically refresh."
    setMaterials((prev) => [material, ...prev])
  }

  function handleYoutubeImported(material) {
    // Sprint 8-18: same optimistic-prepend convention as handleUploaded
    // above — the import response already includes the full material row.
    setMaterials((prev) => [material, ...prev])
  }

  function handleAudioUploaded(material) {
    // Sprint 8-19: same optimistic-prepend convention as handleUploaded/
    // handleYoutubeImported above.
    setMaterials((prev) => [material, ...prev])
  }

  async function handleRename(newName) {
    const { material } = await materialsApi.renameMaterial(renamingMaterial.id, newName)
    setMaterials((prev) => prev.map((m) => (m.id === material.id ? material : m)))
  }

  async function handleDeleteMaterial() {
    await materialsApi.deleteMaterial(deletingMaterial.id)
    setMaterials((prev) => prev.filter((m) => m.id !== deletingMaterial.id))
  }

  async function handleDownload(material) {
    const { url } = await materialsApi.getDownloadUrl(material.id)
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <>
      <Topbar title={subject?.name || 'Subject'} />
      <div className="space-y-6 p-6 md:p-8">
        <Link
          to="/subjects"
          className="inline-flex items-center gap-1.5 text-sm text-ink-soft transition-colors hover:text-ink dark:text-fog dark:hover:text-paper"
        >
          <ArrowLeft className="h-4 w-4" /> Back to subjects
        </Link>

        {loading ? (
          <p className="text-sm text-ink-soft dark:text-fog">Loading…</p>
        ) : error ? (
          <p className="text-sm text-error dark:text-error">Couldn't load this subject: {error}</p>
        ) : (
          <>
            <Card className="p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-center gap-4">
                  <SubjectIcon subject={subject} />
                  <div>
                    <h1 className="font-display text-2xl">{subject.name}</h1>
                    {subject.description && (
                      <p className="mt-1 max-w-md text-sm text-ink-soft dark:text-fog">
                        {subject.description}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setEditOpen(true)} className="gap-1.5">
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setDeleteOpen(true)}
                    className="gap-1.5 border-error/30 text-error hover:bg-error-soft dark:border-error/40 dark:text-error dark:hover:bg-error/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap gap-6 border-t border-ink/10 pt-4 font-mono text-xs text-ink-soft dark:border-paper/10 dark:text-fog">
                <span>
                  {materialsLoading ? '—' : materials.length} {materials.length === 1 ? 'material' : 'materials'}
                </span>
                <span>Created {formatRelativeTime(subject.created_at)}</span>
                <span>Updated {formatRelativeTime(subject.updated_at)}</span>
              </div>
            </Card>

            <SubjectStudyTools
              subjectId={id}
              materials={materials}
              materialsLoading={materialsLoading}
              recentActivity={recentActivity}
              recentActivityLoading={recentActivityLoading}
            />

            <Card>
              <div className="flex items-center justify-between border-b border-ink/10 px-6 py-4 dark:border-paper/10">
                <h2 className="font-display text-lg">Study materials</h2>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setYoutubeOpen(true)} className="gap-1.5">
                    <Video className="h-3.5 w-3.5" /> Add YouTube
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setAudioOpen(true)} className="gap-1.5">
                    <Mic className="h-3.5 w-3.5" /> Add Audio
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setUploadOpen(true)} className="gap-1.5">
                    <UploadCloud className="h-3.5 w-3.5" /> Upload
                  </Button>
                </div>
              </div>

              {materialsLoading ? (
                <p className="px-6 py-8 text-center text-sm text-ink-soft dark:text-fog">
                  Loading materials…
                </p>
              ) : materialsError ? (
                <p className="px-6 py-8 text-center text-sm text-error dark:text-error">
                  Couldn't load materials: {materialsError}
                </p>
              ) : materials.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No study materials yet."
                  description="Upload your first PDF, DOCX, PPT or TXT file."
                  actionLabel="Upload Material"
                  onAction={() => setUploadOpen(true)}
                />
              ) : (
                <div className="p-4">
                  <MaterialGrid
                    materials={materials}
                    onRename={setRenamingMaterial}
                    onDelete={setDeletingMaterial}
                    onDownload={handleDownload}
                  />
                </div>
              )}
            </Card>
          </>
        )}
      </div>

      {subject && (
        <>
          <SubjectDialog
            open={editOpen}
            onClose={() => setEditOpen(false)}
            onSubmit={handleUpdate}
            initialSubject={subject}
          />
          <DeleteSubjectDialog
            open={deleteOpen}
            onClose={() => setDeleteOpen(false)}
            onConfirm={handleDelete}
            subjectName={subject.name}
          />
          <UploadDialog
            open={uploadOpen}
            onClose={() => setUploadOpen(false)}
            subjectId={id}
            onUploaded={handleUploaded}
          />
          <AddYoutubeDialog
            open={youtubeOpen}
            onClose={() => setYoutubeOpen(false)}
            subjectId={id}
            onImported={handleYoutubeImported}
          />
          <UploadAudioDialog
            open={audioOpen}
            onClose={() => setAudioOpen(false)}
            subjectId={id}
            onUploaded={handleAudioUploaded}
          />
          <RenameMaterialDialog
            open={Boolean(renamingMaterial)}
            onClose={() => setRenamingMaterial(null)}
            material={renamingMaterial}
            onRename={handleRename}
          />
          <DeleteMaterialDialog
            open={Boolean(deletingMaterial)}
            onClose={() => setDeletingMaterial(null)}
            onConfirm={handleDeleteMaterial}
            fileName={deletingMaterial?.original_filename}
          />
        </>
      )}
    </>
  )
}

function SubjectIcon({ subject }) {
  const Icon = getSubjectIcon(subject.icon)
  const color = subject.color || '#5B6EF5'
  return (
    <div
      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl"
      style={{ backgroundColor: `${color}1A`, color }}
    >
      <Icon className="h-6 w-6" strokeWidth={1.75} />
    </div>
  )
}

/**
 * Sprint 8-7 — "Subject Study Experience" (brief section 10). A subject
 * as a study workspace: a real "Continue Studying" pointer (from
 * study_activity, scoped to this subject) plus quick links into Chat,
 * Quiz, and Flashcards.
 *
 * Quiz/Flashcards need one specific material to generate from — a
 * subject itself has no "quiz" — so both target the same real material:
 * whichever ready material was most recently studied in this subject, or
 * failing that, the most recently uploaded ready material. If the
 * subject has no ready material yet, those two tools are hidden rather
 * than linking somewhere broken (Chat only needs a subject, so it always
 * shows once the subject has loaded).
 */
function SubjectStudyTools({ subjectId, materials, materialsLoading, recentActivity, recentActivityLoading }) {
  const readyMaterials = materials.filter((m) => m.processing_status === 'completed')
  const mostRecentActivityMaterial = recentActivity[0]
  const targetMaterialId =
    mostRecentActivityMaterial?.materialId && readyMaterials.some((m) => m.id === mostRecentActivityMaterial.materialId)
      ? mostRecentActivityMaterial.materialId
      : readyMaterials[0]?.id

  const loading = materialsLoading || recentActivityLoading

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg">Study this subject</h2>
        {!loading && mostRecentActivityMaterial && (
          <Link to={`/materials/${mostRecentActivityMaterial.materialId}`}>
            <Button size="sm" className="gap-1.5">
              Continue Studying <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Link to={`/chat?subjectId=${subjectId}`}>
          <Button variant="outline" size="sm" className="gap-1.5">
            <MessageSquare className="h-3.5 w-3.5" /> Chat
          </Button>
        </Link>
        {!loading && targetMaterialId && (
          <>
            <Link to={`/materials/${targetMaterialId}/quiz`}>
              <Button variant="outline" size="sm" className="gap-1.5">
                <HelpCircle className="h-3.5 w-3.5" /> Quiz
              </Button>
            </Link>
            <Link to={`/materials/${targetMaterialId}/flashcards`}>
              <Button variant="outline" size="sm" className="gap-1.5">
                <Layers className="h-3.5 w-3.5" /> Flashcards
              </Button>
            </Link>
          </>
        )}
      </div>

      {!loading && !targetMaterialId && (
        <p className="mt-3 text-xs text-ink-soft dark:text-fog">
          Upload and process a material to unlock Quiz and Flashcards for this subject.
        </p>
      )}
    </Card>
  )
}
