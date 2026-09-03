import * as React from 'react'
import * as workspaceApi from '../document-workspace-api'
import {
  createHistory,
  pushHistory,
  undoHistory,
  redoHistory,
  canUndo as historyCanUndo,
  canRedo as historyCanRedo,
  nextLocalId,
  isLocalId,
} from '../annotation-utils'

// PRD §22/§25: "debounced/explicit save", "saving/saved" states. A
// single shared debounce window for all annotation writes (create/
// move/edit/delete) — batches a burst of pointer-driven edits (e.g.
// finishing several highlights back to back) into fewer network calls,
// per §21's "do not write to the DB on every pointer movement."
const SAVE_DEBOUNCE_MS = 800

/**
 * Owns one material's annotation working state: the current list (source
 * of truth for rendering), a bounded undo/redo history over that list,
 * and a debounced sync of pending local changes to the backend. Local
 * state is authoritative for the UI — a save failure surfaces an error
 * without discarding the student's local edits (PRD §10's "save
 * strategy": local working state first, persistence is best-effort on
 * top of it).
 *
 * @param {string|null} materialId
 */
export function useAnnotations(materialId) {
  const [annotations, setAnnotations] = React.useState([])
  const [history, setHistory] = React.useState(() => createHistory([]))
  const [loading, setLoading] = React.useState(false)
  const [loadError, setLoadError] = React.useState(null)
  const [saveState, setSaveState] = React.useState('idle') // idle | saving | saved | error
  const [saveError, setSaveError] = React.useState(null)

  // Tracks which annotations have local changes not yet confirmed saved,
  // keyed by id — cleared as each save resolves. Used only to decide
  // what the next debounced flush needs to send, never rendered.
  const pendingRef = React.useRef(new Map()) // id -> { kind: 'create'|'update'|'delete', data }
  const debounceRef = React.useRef(null)
  const materialIdRef = React.useRef(materialId)
  materialIdRef.current = materialId

  const load = React.useCallback(() => {
    if (!materialId) {
      setAnnotations([])
      setHistory(createHistory([]))
      return
    }
    setLoading(true)
    setLoadError(null)
    workspaceApi
      .listAnnotations(materialId)
      .then((data) => {
        setAnnotations(data.annotations)
        setHistory(createHistory(data.annotations))
      })
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false))
  }, [materialId])

  React.useEffect(() => {
    load()
    pendingRef.current = new Map()
    if (debounceRef.current) clearTimeout(debounceRef.current)
  }, [load])

  function commit(next) {
    setAnnotations(next)
    setHistory((h) => pushHistory(h, next))
  }

  function scheduleFlush() {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(flush, SAVE_DEBOUNCE_MS)
  }

  async function flush() {
    const currentMaterialId = materialIdRef.current
    const pending = pendingRef.current
    if (!currentMaterialId || pending.size === 0) return

    setSaveState('saving')
    setSaveError(null)

    const entries = Array.from(pending.entries())
    pendingRef.current = new Map()

    // A local id that was created AND deleted before ever reaching the
    // server never needs a network call at all.
    const idRemap = new Map() // localId -> serverId

    try {
      for (const [id, change] of entries) {
        if (change.kind === 'delete') {
          if (!isLocalId(id)) {
            await workspaceApi.deleteAnnotation(currentMaterialId, id)
          }
          continue
        }
        if (change.kind === 'create') {
          const { annotation } = await workspaceApi.createAnnotation(currentMaterialId, change.data)
          idRemap.set(id, annotation.id)
          continue
        }
        if (change.kind === 'update') {
          const targetId = idRemap.get(id) || id
          if (isLocalId(targetId)) {
            // A create for this id is still in-flight in this same
            // batch (shouldn't normally happen given debouncing, but
            // guards against a rapid create+edit landing in one flush)
            // — skip; the create already carries the latest data since
            // commit() always stores the current full annotation.
            continue
          }
          await workspaceApi.updateAnnotation(currentMaterialId, targetId, change.data)
        }
      }

      // Reconcile any local ids that just became real server ids so
      // subsequent edits/deletes target the right row.
      if (idRemap.size > 0) {
        setAnnotations((prev) => prev.map((a) => (idRemap.has(a.id) ? { ...a, id: idRemap.get(a.id) } : a)))
      }

      setSaveState('saved')
    } catch (err) {
      setSaveState('error')
      setSaveError(err.message || 'Could not save annotations.')
      // Failed changes are dropped from the retry queue rather than
      // silently retried forever — the student can trigger a fresh save
      // by editing again, and the error state above surfaces the
      // failure rather than hiding it.
    }
  }

  function queueChange(id, kind, data) {
    const existing = pendingRef.current.get(id)
    // A create followed by an update for the same not-yet-saved id
    // collapses to a single create with the latest data — no need to
    // send two requests for something that never left the browser yet.
    if (existing?.kind === 'create' && kind === 'update') {
      pendingRef.current.set(id, { kind: 'create', data: { ...existing.data, ...data } })
    } else if (kind === 'delete') {
      pendingRef.current.set(id, { kind: 'delete' })
    } else {
      pendingRef.current.set(id, { kind, data })
    }
    scheduleFlush()
  }

  function addAnnotation(partial) {
    const id = nextLocalId()
    const annotation = { id, ...partial }
    commit([...annotations, annotation])
    queueChange(id, 'create', {
      type: annotation.type,
      pageOrSection: annotation.pageOrSection,
      position: annotation.position,
      content: annotation.content ?? null,
      style: annotation.style ?? {},
    })
    return annotation
  }

  function updateAnnotationLocal(id, patch) {
    const next = annotations.map((a) => (a.id === id ? { ...a, ...patch } : a))
    commit(next)
    queueChange(id, 'update', patch)
  }

  function removeAnnotation(id) {
    const next = annotations.filter((a) => a.id !== id)
    commit(next)
    queueChange(id, 'delete')
  }

  function undo() {
    setHistory((h) => {
      const next = undoHistory(h)
      setAnnotations(next.present)
      diffAndQueue(history.present, next.present)
      return next
    })
  }

  function redo() {
    setHistory((h) => {
      const next = redoHistory(h)
      setAnnotations(next.present)
      diffAndQueue(history.present, next.present)
      return next
    })
  }

  /**
   * Undo/redo mutate local state directly (jumping to a snapshot rather
   * than replaying one queueChange at a time), so this reconciles the
   * pending-save queue against the delta between two full snapshots —
   * still ends up sending the same create/update/delete calls a manual
   * edit would, just derived from a diff instead of from the action that
   * originally produced it.
   */
  function diffAndQueue(before, after) {
    const beforeIds = new Set(before.map((a) => a.id))
    const afterMap = new Map(after.map((a) => [a.id, a]))

    for (const a of after) {
      if (!beforeIds.has(a.id)) {
        queueChange(a.id, 'create', {
          type: a.type,
          pageOrSection: a.pageOrSection,
          position: a.position,
          content: a.content ?? null,
          style: a.style ?? {},
        })
      }
    }
    for (const b of before) {
      if (!afterMap.has(b.id)) {
        queueChange(b.id, 'delete')
      } else {
        const a = afterMap.get(b.id)
        if (JSON.stringify(a) !== JSON.stringify(b)) {
          queueChange(a.id, 'update', {
            type: a.type,
            pageOrSection: a.pageOrSection,
            position: a.position,
            content: a.content ?? null,
            style: a.style ?? {},
          })
        }
      }
    }
  }

  return {
    annotations,
    loading,
    loadError,
    saveState,
    saveError,
    canUndo: historyCanUndo(history),
    canRedo: historyCanRedo(history),
    addAnnotation,
    updateAnnotation: updateAnnotationLocal,
    removeAnnotation,
    undo,
    redo,
    reload: load,
    flushNow: flush,
  }
}
