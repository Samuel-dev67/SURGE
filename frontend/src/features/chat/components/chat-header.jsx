import { Globe, LayoutPanelLeft } from 'lucide-react'
import { ExplanationModeSelector } from './explanation-mode-selector'
import { cn } from '@/lib/utils'

// Sprint 8-16: Web Research toggle. A plain two-state pill next to the
// explanation-mode selector — matches Part 13's suggested UI ("Chat
// [Material] [Web Research]") without introducing a second nav/tab
// system. `researchMode`/`onToggleResearch` are both optional so every
// existing caller of ChatHeader (none currently pass them) keeps working
// unchanged.
function ResearchModeToggle({ researchMode, onToggle }) {
  if (!onToggle) return null
  return (
    <button
      type="button"
      onClick={() => onToggle(!researchMode)}
      className={cn(
        'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors',
        researchMode
          ? 'bg-creative text-white'
          : 'bg-ink/5 text-ink-soft hover:bg-ink/10 dark:bg-paper/10 dark:text-fog dark:hover:bg-paper/15'
      )}
      title="Web Research uses external sources from the web, alongside your uploaded material."
    >
      <Globe className="h-3.5 w-3.5" />
      Web Research
    </button>
  )
}

// Sprint 8-23: Document Workspace toggle. Same two-state pill pattern as
// ResearchModeToggle immediately above — additive, optional props, every
// existing ChatHeader caller (there are none passing these yet either)
// keeps working unchanged.
function WorkspaceModeToggle({ workspaceMode, onToggle }) {
  if (!onToggle) return null
  return (
    <button
      type="button"
      onClick={() => onToggle(!workspaceMode)}
      className={cn(
        'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors',
        workspaceMode
          ? 'bg-indigo text-white'
          : 'bg-ink/5 text-ink-soft hover:bg-ink/10 dark:bg-paper/10 dark:text-fog dark:hover:bg-paper/15'
      )}
      title="Open a document alongside chat, with highlighting and notes."
    >
      <LayoutPanelLeft className="h-3.5 w-3.5" />
      Workspace
    </button>
  )
}

export function ChatHeader({ subjectName, sessionTitle, mode, onModeChange, researchMode, onToggleResearch, workspaceMode, onToggleWorkspace }) {
  return (
    <div className="flex flex-col gap-3 border-b border-ink/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-paper/10">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">
          {researchMode ? 'Web Research' : sessionTitle || 'New study session'}
        </p>
        {subjectName && (
          <p className="truncate font-mono text-xs text-ink-soft dark:text-fog">{subjectName}</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {!researchMode && <ExplanationModeSelector mode={mode} onChange={onModeChange} />}
        <WorkspaceModeToggle workspaceMode={workspaceMode} onToggle={onToggleWorkspace} />
        <ResearchModeToggle researchMode={researchMode} onToggle={onToggleResearch} />
      </div>
    </div>
  )
}
