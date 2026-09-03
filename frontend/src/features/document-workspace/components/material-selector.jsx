import * as React from 'react'
import { FileText, Loader2 } from 'lucide-react'
import { Select } from '@/components/ui/select'
import * as materialsApi from '@/features/materials/materials-api'

/**
 * Sprint 8-23: Document Workspace — Phase 2 material selector.
 *
 * Reuses materials-api.listMaterials(subjectId) as-is: that endpoint
 * already returns only the authenticated caller's own materials for the
 * given subject (server-side ownership scoping — see materials-service.js,
 * Phase 0 audit finding), so this component never needs, and never sends,
 * a client-supplied user id. It only ever asks "materials for this
 * subject" and trusts the backend to answer for "this user" implicitly.
 */
export function MaterialSelector({ subjectId, selectedMaterialId, onSelect }) {
  const [materials, setMaterials] = React.useState([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState(null)

  React.useEffect(() => {
    if (!subjectId) return
    let cancelled = false
    setLoading(true)
    setError(null)
    materialsApi
      .listMaterials(subjectId)
      .then((data) => {
        if (cancelled) return
        setMaterials(data.materials || [])
      })
      .catch((err) => {
        if (!cancelled) setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [subjectId])

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-ink-soft dark:text-fog">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading materials…
      </div>
    )
  }

  if (error) {
    return <p className="text-sm text-error">Couldn't load your materials: {error}</p>
  }

  if (materials.length === 0) {
    return (
      <div className="flex items-center gap-2 text-sm text-ink-soft dark:text-fog">
        <FileText className="h-4 w-4" />
        No materials uploaded to this subject yet.
      </div>
    )
  }

  return (
    <Select
      value={selectedMaterialId || ''}
      onChange={(e) => onSelect(e.target.value || null)}
      aria-label="Select a material to open in the workspace"
    >
      <option value="">Select a material…</option>
      {materials.map((material) => (
        <option key={material.id} value={material.id} disabled={material.processing_status === 'failed'}>
          {material.original_filename}
          {material.processing_status === 'processing' ? ' (processing…)' : ''}
          {material.processing_status === 'failed' ? ' (failed to process)' : ''}
        </option>
      ))}
    </Select>
  )
}
