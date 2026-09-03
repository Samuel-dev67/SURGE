import * as React from 'react'
import {
  Sparkles,
  Loader2,
  AlertCircle,
  RefreshCw,
  BookOpen,
  Save,
  Trash2,
  Plus,
  ChevronDown,
  ChevronRight,
  Check,
  X,
  FileText,
  List,
  ListOrdered,
  Tags,
  Table as TableIcon,
  Sigma,
  Lightbulb,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/ui/empty-state'
import * as notesApi from '@/features/notes/notes-api'

// Sprint 8-11: block type metadata used both for the "add block" picker
// and for the icon/label shown on each existing block — a single source
// so a new block type only needs to be registered once.
const BLOCK_TYPES = [
  { type: 'paragraph', label: 'Paragraph', icon: FileText, empty: () => ({ type: 'paragraph', text: '' }) },
  { type: 'bullets', label: 'Bullet List', icon: List, empty: () => ({ type: 'bullets', items: [''] }) },
  { type: 'numbered', label: 'Numbered List', icon: ListOrdered, empty: () => ({ type: 'numbered', items: [''] }) },
  {
    type: 'key_terms',
    label: 'Key Terms',
    icon: Tags,
    empty: () => ({ type: 'key_terms', items: [{ term: '', definition: '' }] }),
  },
  {
    type: 'table',
    label: 'Table',
    icon: TableIcon,
    empty: () => ({ type: 'table', headers: ['Column 1', 'Column 2'], rows: [['', '']] }),
  },
  { type: 'equation', label: 'Equation', icon: Sigma, empty: () => ({ type: 'equation', text: '', caption: '' }) },
  { type: 'example', label: 'Example', icon: Lightbulb, empty: () => ({ type: 'example', text: '' }) },
]

function blockMeta(type) {
  return BLOCK_TYPES.find((b) => b.type === type) || BLOCK_TYPES[0]
}

function newSectionId() {
  return `sec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

/**
 * Citation badges, matching MaterialSummary's/QuizPage's CitationList —
 * kept as its own copy for the same reason those aren't shared/exported.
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

/** Small icon-only button, used throughout the editor for add/remove/delete affordances. */
function IconButton({ icon: Icon, label, onClick, tone = 'default', className = '' }) {
  const toneClass =
    tone === 'danger'
      ? 'text-ink-soft hover:bg-error-soft hover:text-error dark:text-fog'
      : 'text-ink-soft hover:bg-ink/5 dark:text-fog dark:hover:bg-paper/10'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${toneClass} ${className}`}
    >
      <Icon className="h-3.5 w-3.5" />
    </button>
  )
}

/**
 * Editable list (bullets/numbered) — one line of text per item. Editing
 * lists as newline-delimited text (rather than a per-item add/remove-row
 * UI) is a deliberate scope tradeoff: it lets a student reorder, split,
 * or merge points just by editing text, without a heavier drag/reorder
 * interface this sprint didn't call for.
 */
function ListBlockEditor({ block, onChange }) {
  return (
    <Textarea
      value={block.items.join('\n')}
      onChange={(e) => onChange({ ...block, items: e.target.value.split('\n') })}
      placeholder="One point per line…"
      className="min-h-[72px] text-sm"
    />
  )
}

function KeyTermsBlockEditor({ block, onChange }) {
  const items = block.items.length ? block.items : [{ term: '', definition: '' }]

  function updateItem(i, patch) {
    onChange({ ...block, items: items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)) })
  }
  function removeItem(i) {
    onChange({ ...block, items: items.filter((_, idx) => idx !== i) })
  }
  function addItem() {
    onChange({ ...block, items: [...items, { term: '', definition: '' }] })
  }

  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} className="flex items-start gap-2">
          <Input
            value={it.term}
            onChange={(e) => updateItem(i, { term: e.target.value })}
            placeholder="Term"
            className="h-9 w-40 shrink-0 text-sm"
          />
          <Textarea
            value={it.definition}
            onChange={(e) => updateItem(i, { definition: e.target.value })}
            placeholder="Definition"
            className="min-h-9 flex-1 text-sm"
          />
          <IconButton icon={X} label="Remove term" tone="danger" onClick={() => removeItem(i)} />
        </div>
      ))}
      <Button variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={addItem}>
        <Plus className="h-3.5 w-3.5" /> Add term
      </Button>
    </div>
  )
}

function TableBlockEditor({ block, onChange }) {
  const headers = block.headers.length ? block.headers : ['Column 1']
  const rows = block.rows.length ? block.rows : [headers.map(() => '')]

  function updateHeader(i, value) {
    onChange({ ...block, headers: headers.map((h, idx) => (idx === i ? value : h)) })
  }
  function updateCell(r, c, value) {
    onChange({ ...block, rows: rows.map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === c ? value : cell)) : row)) })
  }
  function addColumn() {
    onChange({
      ...block,
      headers: [...headers, `Column ${headers.length + 1}`],
      rows: rows.map((row) => [...row, '']),
    })
  }
  function removeColumn(i) {
    onChange({ ...block, headers: headers.filter((_, idx) => idx !== i), rows: rows.map((row) => row.filter((_, idx) => idx !== i)) })
  }
  function addRow() {
    onChange({ ...block, rows: [...rows, headers.map(() => '')] })
  }
  function removeRow(i) {
    onChange({ ...block, rows: rows.filter((_, idx) => idx !== i) })
  }

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-ink/10 dark:border-paper/15">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="bg-ink/5 dark:bg-paper/5">
            <tr>
              {headers.map((h, i) => (
                <th key={i} className="min-w-[120px] p-1.5">
                  <div className="flex items-center gap-1">
                    <Input value={h} onChange={(e) => updateHeader(i, e.target.value)} className="h-8 text-xs font-medium" />
                    {headers.length > 1 && <IconButton icon={X} label="Remove column" tone="danger" onClick={() => removeColumn(i)} />}
                  </div>
                </th>
              ))}
              <th className="w-9" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => (
              <tr key={ri} className="border-t border-ink/10 dark:border-paper/10">
                {row.map((cell, ci) => (
                  <td key={ci} className="p-1.5">
                    <Input value={cell} onChange={(e) => updateCell(ri, ci, e.target.value)} className="h-8 text-xs" />
                  </td>
                ))}
                <td className="p-1.5">
                  {rows.length > 1 && <IconButton icon={Trash2} label="Remove row" tone="danger" onClick={() => removeRow(ri)} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2">
        <Button variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={addRow}>
          <Plus className="h-3.5 w-3.5" /> Add row
        </Button>
        <Button variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={addColumn}>
          <Plus className="h-3.5 w-3.5" /> Add column
        </Button>
      </div>
    </div>
  )
}

/**
 * Equations are stored/edited as plain text, not LaTeX/KaTeX — this app
 * has no equation-rendering library (see prompt-builder.js's
 * buildNotesPrompt header comment for the inspection finding), so this
 * renders as a monospace preview instead of typeset math. Safe (no markup
 * injection risk) at the cost of not rendering fraction bars/superscripts
 * visually — a documented, deliberate scope limit for this sprint.
 */
function EquationBlockEditor({ block, onChange }) {
  return (
    <div className="space-y-2">
      <Input
        value={block.text}
        onChange={(e) => onChange({ ...block, text: e.target.value })}
        placeholder="e.g. F = ma"
        className="font-mono text-sm"
      />
      <Input
        value={block.caption || ''}
        onChange={(e) => onChange({ ...block, caption: e.target.value })}
        placeholder="Caption (optional)"
        className="text-xs"
      />
      {block.text && (
        <div className="rounded-lg bg-ink/5 px-3 py-2 font-mono text-sm dark:bg-paper/10">{block.text}</div>
      )}
    </div>
  )
}

function BlockEditor({ block, onChange }) {
  switch (block.type) {
    case 'paragraph':
    case 'example':
      return (
        <Textarea
          value={block.text}
          onChange={(e) => onChange({ ...block, text: e.target.value })}
          className="min-h-[72px] text-sm"
        />
      )
    case 'bullets':
    case 'numbered':
      return <ListBlockEditor block={block} onChange={onChange} />
    case 'key_terms':
      return <KeyTermsBlockEditor block={block} onChange={onChange} />
    case 'table':
      return <TableBlockEditor block={block} onChange={onChange} />
    case 'equation':
      return <EquationBlockEditor block={block} onChange={onChange} />
    default:
      return null
  }
}

function Block({ block, onChange, onDelete }) {
  const meta = blockMeta(block.type)
  const Icon = meta.icon
  return (
    <div className="rounded-lg border border-ink/10 p-3 dark:border-paper/10">
      <div className="mb-2 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-soft dark:text-fog">
          <Icon className="h-3.5 w-3.5" /> {meta.label}
        </span>
        <IconButton icon={Trash2} label={`Delete ${meta.label.toLowerCase()}`} tone="danger" onClick={onDelete} />
      </div>
      <BlockEditor block={block} onChange={onChange} />
    </div>
  )
}

/**
 * One section: heading, level toggle, its blocks, an "add block" picker,
 * a two-step delete-section confirm (inline, not a modal — a full Dialog
 * per repeated small delete felt heavier than this feature needed), and
 * a "regenerate this section" action.
 */
function Section({ section, onChange, onDelete, onRegenerate, regenerating }) {
  const [collapsed, setCollapsed] = React.useState(false)
  const [confirmingDelete, setConfirmingDelete] = React.useState(false)
  const [addingType, setAddingType] = React.useState('paragraph')

  function updateBlock(i, updated) {
    onChange({ ...section, blocks: section.blocks.map((b, idx) => (idx === i ? updated : b)) })
  }
  function deleteBlock(i) {
    onChange({ ...section, blocks: section.blocks.filter((_, idx) => idx !== i) })
  }
  function addBlock() {
    onChange({ ...section, blocks: [...section.blocks, blockMeta(addingType).empty()] })
  }

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-1 items-start gap-2">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="mt-2 shrink-0 text-ink-soft hover:text-ink dark:text-fog dark:hover:text-paper"
            aria-label={collapsed ? 'Expand section' : 'Collapse section'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          <div className="flex-1 space-y-1.5">
            <Input
              value={section.heading}
              onChange={(e) => onChange({ ...section, heading: e.target.value })}
              className={section.level === 1 ? 'h-10 font-display text-base' : 'h-9 text-sm'}
              placeholder="Section heading"
            />
            <button
              type="button"
              onClick={() => onChange({ ...section, level: section.level === 1 ? 2 : 1 })}
              className="text-[11px] text-ink-soft underline decoration-dotted hover:text-ink dark:text-fog dark:hover:text-paper"
            >
              {section.level === 1 ? 'Heading' : 'Subheading'} · click to toggle
            </button>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <IconButton
            icon={regenerating ? Loader2 : RefreshCw}
            label="Regenerate this section"
            onClick={onRegenerate}
            className={regenerating ? 'animate-spin' : ''}
          />
          {confirmingDelete ? (
            <>
              <Button variant="destructive" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={onDelete}>
                <Check className="h-3 w-3" /> Confirm
              </Button>
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setConfirmingDelete(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <IconButton icon={Trash2} label="Delete section" tone="danger" onClick={() => setConfirmingDelete(true)} />
          )}
        </div>
      </div>

      {!collapsed && (
        <>
          <div className="space-y-3">
            {section.blocks.map((block, i) => (
              <Block key={i} block={block} onChange={(updated) => updateBlock(i, updated)} onDelete={() => deleteBlock(i)} />
            ))}
            {section.blocks.length === 0 && (
              <p className="text-xs text-ink-soft dark:text-fog">This section has no content yet — add a block below.</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-ink/10 pt-3 dark:border-paper/10">
            <select
              value={addingType}
              onChange={(e) => setAddingType(e.target.value)}
              className="h-9 rounded-lg border border-ink/15 bg-paper px-2.5 text-xs text-ink dark:border-paper/20 dark:bg-charcoal-raised dark:text-paper"
            >
              {BLOCK_TYPES.map((b) => (
                <option key={b.type} value={b.type}>
                  {b.label}
                </option>
              ))}
            </select>
            <Button variant="outline" size="sm" className="h-9 gap-1.5 text-xs" onClick={addBlock}>
              <Plus className="h-3.5 w-3.5" /> Add block
            </Button>
          </div>

          <CitationList citations={section.citations} />
        </>
      )}
    </Card>
  )
}

/**
 * Rich Notes editor (Sprint 8-11). Self-contained, mirroring
 * MaterialSummary's "owns its whole state machine" approach:
 *   loading (initial fetch) -> empty | ready
 *                                       \-> error (retry)
 * plus a separate `generating`/`regeneratingSectionId`/`saving` overlay
 * state layered on top of `ready` once a document exists to edit.
 *
 * Unsaved changes are tracked via a `dirty` flag set on every local edit
 * and cleared on successful Generate/Save — a `beforeunload` handler
 * warns the student before navigating away with unsaved edits, per the
 * sprint's "unsaved-changes handling if needed."
 */
export function NotesEditor({ materialId, ready }) {
  const [status, setStatus] = React.useState('loading') // loading | empty | ready | error
  const [error, setError] = React.useState(null)
  const [generating, setGenerating] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [saveError, setSaveError] = React.useState(null)
  const [savedAt, setSavedAt] = React.useState(null)
  const [regeneratingSectionId, setRegeneratingSectionId] = React.useState(null)
  const [regenerateError, setRegenerateError] = React.useState(null)

  const [title, setTitle] = React.useState('')
  const [sections, setSections] = React.useState([])
  const [truncated, setTruncated] = React.useState(false)
  const [dirty, setDirty] = React.useState(false)

  const load = React.useCallback(() => {
    setStatus('loading')
    setError(null)
    notesApi
      .getNotes(materialId)
      .then(({ notes }) => {
        if (notes) {
          setTitle(notes.title)
          setSections(notes.sections)
          setTruncated(notes.truncated)
          setStatus('ready')
        } else {
          setStatus('empty')
        }
        setDirty(false)
      })
      .catch((err) => {
        setError(err.message || 'Something went wrong. Please try again.')
        setStatus('error')
      })
  }, [materialId])

  React.useEffect(() => {
    load()
  }, [load])

  // Sprint 8-11 unsaved-changes handling: warn before an accidental tab
  // close/navigation loses edits that haven't been Saved yet.
  React.useEffect(() => {
    function handleBeforeUnload(e) {
      if (!dirty) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [dirty])

  function markDirty(fn) {
    return (...args) => {
      fn(...args)
      setDirty(true)
      setSaveError(null)
    }
  }

  const setSectionAt = markDirty((i, updated) => {
    setSections((prev) => prev.map((s, idx) => (idx === i ? updated : s)))
  })
  const deleteSectionAt = markDirty((i) => {
    setSections((prev) => prev.filter((_, idx) => idx !== i))
  })
  const addSection = markDirty(() => {
    setSections((prev) => [...prev, { id: newSectionId(), heading: '', level: 1, blocks: [], citations: [] }])
  })
  const setTitleValue = markDirty((value) => setTitle(value))

  async function handleGenerate() {
    setGenerating(true)
    setError(null)
    try {
      const { notes } = await notesApi.generateNotes(materialId)
      setTitle(notes.title)
      setSections(notes.sections)
      setTruncated(notes.truncated)
      setStatus('ready')
      setDirty(false)
      setSavedAt(notes.updatedAt)
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
      setStatus(status === 'ready' ? 'ready' : 'error') // a failed regenerate-all from an existing doc shouldn't blank the editor
    } finally {
      setGenerating(false)
    }
  }

  async function handleRegenerateSection(section, index) {
    if (!section.heading.trim()) return
    setRegeneratingSectionId(section.id)
    setRegenerateError(null)
    try {
      const { section: fresh } = await notesApi.regenerateSection(materialId, section.heading.trim())
      setSectionAt(index, { ...fresh, id: section.id })
    } catch (err) {
      setRegenerateError(err.message || 'Could not regenerate this section. Please try again.')
    } finally {
      setRegeneratingSectionId(null)
    }
  }

  async function handleSave() {
    setSaving(true)
    setSaveError(null)
    try {
      const cleanSections = sections
        .map((s) => ({ ...s, heading: s.heading.trim() }))
        .filter((s) => s.heading && s.blocks.length > 0)
      const { notes } = await notesApi.saveNotes(materialId, { title: title.trim() || 'Untitled Notes', sections: cleanSections })
      setSections(notes.sections)
      setTitle(notes.title)
      setSavedAt(notes.updatedAt)
      setDirty(false)
    } catch (err) {
      setSaveError(err.message || 'Could not save your changes. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  if (status === 'loading') {
    return (
      <Card className="p-6">
        <div className="flex items-center gap-2 text-sm text-ink-soft dark:text-fog">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> Loading notes…
        </div>
      </Card>
    )
  }

  if (status === 'error') {
    return (
      <Card className="space-y-3 p-6">
        <div className="flex items-start gap-2 rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={load}>
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </Button>
      </Card>
    )
  }

  if (status === 'empty') {
    return (
      <Card>
        <EmptyState
          icon={Sparkles}
          title="No notes yet"
          description="Generate structured, editable study notes — headings, key terms, tables, and more — grounded in this material."
        />
        <div className="flex justify-center pb-6">
          <Button size="sm" className="gap-1.5" disabled={!ready || generating} onClick={handleGenerate}>
            {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {generating ? 'Generating…' : 'Generate Notes'}
          </Button>
        </div>
        {error && <p className="pb-6 text-center text-sm text-error dark:text-error">{error}</p>}
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Input
            value={title}
            onChange={(e) => setTitleValue(e.target.value)}
            className="h-11 flex-1 font-display text-lg"
            placeholder="Notes title"
          />
          <div className="flex shrink-0 items-center gap-2">
            {dirty && <span className="text-xs text-attention">Unsaved changes</span>}
            {!dirty && savedAt && <span className="text-xs text-success">Saved</span>}
            <Button variant="outline" size="sm" className="gap-1.5" disabled={saving || !dirty} onClick={handleSave}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {saving ? 'Saving…' : 'Save'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              disabled={!ready || generating}
              onClick={handleGenerate}
              title="Regenerates the whole document from the material — your current edits will be replaced"
            >
              {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              {generating ? 'Regenerating…' : 'Regenerate All'}
            </Button>
          </div>
        </div>

        {saveError && (
          <div className="flex items-start gap-2 rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{saveError}</span>
          </div>
        )}
        {regenerateError && (
          <div className="flex items-start gap-2 rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{regenerateError}</span>
          </div>
        )}
        {truncated && (
          <p className="text-xs text-ink-soft dark:text-fog">
            This material is long — these notes are based on as much of it as fits in one AI request, not necessarily the
            entire document.
          </p>
        )}
      </Card>

      <div className="space-y-3">
        {sections.map((section, i) => (
          <Section
            key={section.id || i}
            section={section}
            index={i}
            onChange={(updated) => setSectionAt(i, updated)}
            onDelete={() => deleteSectionAt(i)}
            onRegenerate={() => handleRegenerateSection(section, i)}
            regenerating={regeneratingSectionId === section.id}
          />
        ))}
      </div>

      <Button variant="outline" size="sm" className="gap-1.5" onClick={addSection}>
        <Plus className="h-3.5 w-3.5" /> Add section
      </Button>
    </div>
  )
}
