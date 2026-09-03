import * as React from 'react'
import { BookPlus } from 'lucide-react'
import { Topbar } from '@/layouts/topbar'
import { EmptyState } from '@/components/ui/empty-state'
import { SubjectGrid } from '@/features/subjects/components/subject-grid'
import { SubjectsToolbar } from '@/features/subjects/components/subjects-toolbar'
import { SubjectDialog } from '@/features/subjects/components/subject-dialog'
import { DeleteSubjectDialog } from '@/features/subjects/components/delete-subject-dialog'
import * as subjectsApi from '@/features/subjects/subjects-api'
import * as materialsApi from '@/features/materials/materials-api'

export function SubjectsPage() {
  const [subjects, setSubjects] = React.useState([])
  const [materialCounts, setMaterialCounts] = React.useState({})
  const [loading, setLoading] = React.useState(true)
  const [loadError, setLoadError] = React.useState(null)
  const [query, setQuery] = React.useState('')
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [editingSubject, setEditingSubject] = React.useState(null)
  const [deletingSubject, setDeletingSubject] = React.useState(null)

  React.useEffect(() => {
    subjectsApi
      .listSubjects()
      .then((data) => setSubjects(data.subjects))
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false))

    // Best-effort — per-subject material counts are a nice-to-have on the
    // card, not blocking. If this fails, SubjectCard just shows "—".
    materialsApi
      .listMaterials()
      .then((data) => {
        const counts = {}
        for (const material of data.materials) {
          counts[material.subject_id] = (counts[material.subject_id] || 0) + 1
        }
        setMaterialCounts(counts)
      })
      .catch(() => {})
  }, [])

  // Lightweight, client-side, name-only search — subjects lists are small
  // enough that a dedicated search endpoint would be over-engineering here.
  const filtered = subjects.filter((s) => s.name.toLowerCase().includes(query.toLowerCase()))

  function openCreateDialog() {
    setEditingSubject(null)
    setDialogOpen(true)
  }

  function openEditDialog(subject) {
    setEditingSubject(subject)
    setDialogOpen(true)
  }

  async function handleSubmit(payload) {
    if (editingSubject) {
      const { subject } = await subjectsApi.updateSubject(editingSubject.id, payload)
      setSubjects((prev) => prev.map((s) => (s.id === subject.id ? subject : s)))
    } else {
      const { subject } = await subjectsApi.createSubject(payload)
      setSubjects((prev) => [subject, ...prev])
    }
  }

  async function handleDelete() {
    await subjectsApi.deleteSubject(deletingSubject.id)
    setSubjects((prev) => prev.filter((s) => s.id !== deletingSubject.id))
  }

  return (
    <>
      <Topbar title="Subjects" />
      <div className="space-y-6 p-6 md:p-8">
        <SubjectsToolbar query={query} onQueryChange={setQuery} onCreate={openCreateDialog} />

        {loading ? (
          <p className="text-sm text-ink-soft dark:text-fog">Loading subjects…</p>
        ) : loadError ? (
          <p className="text-sm text-error dark:text-error">Couldn't load subjects: {loadError}</p>
        ) : subjects.length === 0 ? (
          <EmptyState
            icon={BookPlus}
            title="No subjects yet."
            description="Create your first subject to start organizing your study materials."
            actionLabel="Create Subject"
            onAction={openCreateDialog}
          />
        ) : filtered.length === 0 ? (
          <p className="text-sm text-ink-soft dark:text-fog">No subjects match "{query}".</p>
        ) : (
          <SubjectGrid
            subjects={filtered}
            materialCounts={materialCounts}
            onEdit={openEditDialog}
            onDelete={setDeletingSubject}
          />
        )}
      </div>

      <SubjectDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSubmit={handleSubmit}
        initialSubject={editingSubject}
      />
      <DeleteSubjectDialog
        open={Boolean(deletingSubject)}
        onClose={() => setDeletingSubject(null)}
        onConfirm={handleDelete}
        subjectName={deletingSubject?.name}
      />
    </>
  )
}
