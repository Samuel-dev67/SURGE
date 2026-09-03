import { X, MessageSquare, Trash2 } from 'lucide-react'
import { NewChatButton } from './new-chat-button'
import { cn, formatRelativeTime } from '@/lib/utils'

function ConversationList({ conversations, activeId, onSelect, onDelete, loading }) {
  if (loading) {
    return <p className="px-3 py-4 text-center text-xs text-ink-soft dark:text-fog">Loading…</p>
  }

  if (conversations.length === 0) {
    return (
      <p className="px-3 py-4 text-center text-xs text-ink-soft dark:text-fog">No study sessions yet</p>
    )
  }

  return (
    <ul className="space-y-1">
      {conversations.map((c) => (
        <li key={c.id} className="group relative">
          <button
            onClick={() => onSelect(c.id)}
            className={cn(
              'flex w-full flex-col items-start gap-0.5 rounded-lg px-3 py-2 pr-8 text-left transition-colors',
              c.id === activeId ? 'bg-indigo/10' : 'hover:bg-ink/5 dark:hover:bg-paper/10'
            )}
          >
            <span
              className={cn(
                'flex items-center gap-1.5 truncate text-sm font-medium',
                c.id === activeId && 'text-indigo'
              )}
            >
              <MessageSquare className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{c.title}</span>
            </span>
            <span className="pl-5 font-mono text-xs text-ink-soft dark:text-fog">
              {formatRelativeTime(c.updated_at)}
            </span>
          </button>
          <button
            onClick={() => onDelete(c)}
            aria-label="Delete study session"
            className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full text-ink-soft opacity-0 transition-opacity hover:bg-error/10 hover:text-error group-hover:opacity-100 dark:text-fog dark:hover:text-error"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </li>
      ))}
    </ul>
  )
}

export function ConversationSidebar({
  conversations,
  activeId,
  onSelect,
  onNew,
  onDelete,
  loading,
  mobileOpen,
  onCloseMobile,
}) {
  return (
    <>
      {/* Desktop: static column */}
      <div className="hidden h-full w-72 shrink-0 flex-col border-r border-ink/10 md:flex dark:border-paper/10">
        <div className="p-4">
          <NewChatButton onClick={onNew} />
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-4">
          <ConversationList
            conversations={conversations}
            activeId={activeId}
            onSelect={onSelect}
            onDelete={onDelete}
            loading={loading}
          />
        </div>
      </div>

      {/* Mobile: overlay drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="flex w-72 flex-col border-r border-ink/10 bg-paper px-2 py-4 dark:border-paper/10 dark:bg-charcoal">
            <div className="flex items-center justify-between px-2 pb-3">
              <span className="text-sm font-medium">Study Sessions</span>
              <button
                onClick={onCloseMobile}
                aria-label="Close"
                className="flex h-7 w-7 items-center justify-center text-ink-soft dark:text-fog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="px-2 pb-3">
              <NewChatButton onClick={onNew} />
            </div>
            <div className="flex-1 overflow-y-auto">
              <ConversationList
                conversations={conversations}
                activeId={activeId}
                onSelect={onSelect}
                onDelete={onDelete}
                loading={loading}
              />
            </div>
          </div>
          <div className="flex-1 bg-ink/30" onClick={onCloseMobile} aria-hidden />
        </div>
      )}
    </>
  )
}
