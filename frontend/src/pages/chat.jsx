import * as React from 'react'
import { useSearchParams } from 'react-router-dom'
import { PanelLeft, Sparkles } from 'lucide-react'
import { Topbar } from '@/layouts/topbar'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ConversationSidebar } from '@/features/chat/components/conversation-sidebar'
import { ChatWindow } from '@/features/chat/components/chat-window'
import { ChatHeader } from '@/features/chat/components/chat-header'
import { DeleteStudySessionDialog } from '@/features/chat/components/delete-study-session-dialog'
import { ResearchPanel } from '@/features/research/components/research-panel'
import { DocumentWorkspace } from '@/features/document-workspace/document-workspace'
import { useChat } from '@/features/chat/hooks/use-chat'
import { EXPLANATION_MODES } from '@/features/chat/explanation-modes'
import * as subjectsApi from '@/features/subjects/subjects-api'
import { getSubjectIcon } from '@/features/subjects/subject-options'

export function ChatPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const subjectId = searchParams.get('subjectId')
  // Sprint 8-1: optional deep link from a unified-search chat result
  // (/chat?subjectId=...&conversationId=...) — undefined for every other
  // entry point into this page, in which case SubjectChat behaves exactly
  // as before (no conversation pre-selected).
  const conversationId = searchParams.get('conversationId')
  // Sprint 8-2: optional deep link from the Material Viewer's "Explain"
  // action (/chat?subjectId=...&mode=step-by-step) — reuses the existing
  // EXPLANATION_MODES rather than introducing a second explanation
  // concept. Validated against the same key list the mode selector
  // itself uses, so an unrecognized/stale value is silently ignored
  // rather than being passed through to useChat's setMode.
  const requestedMode = searchParams.get('mode')
  const initialMode = EXPLANATION_MODES.some((m) => m.key === requestedMode) ? requestedMode : null

  if (!subjectId) {
    return <SubjectPicker onPick={(id) => setSearchParams({ subjectId: id })} />
  }

  return <SubjectChat subjectId={subjectId} initialConversationId={conversationId} initialMode={initialMode} />
}

/**
 * "A Study Session must always belong to a Subject... If no Subject is
 * selected, display a friendly empty state. Do NOT invent a default
 * subject." — this is that empty state, with a real list of the user's
 * subjects to pick from (reuses the existing subjects-api.js, no
 * duplicate API logic).
 */
function SubjectPicker({ onPick }) {
  const [subjects, setSubjects] = React.useState([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState(null)

  React.useEffect(() => {
    subjectsApi
      .listSubjects()
      .then((data) => setSubjects(data.subjects))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  return (
    <>
      <Topbar title="AI Chat" />
      <div className="space-y-6 p-6 md:p-8">
        <p className="max-w-lg text-sm text-ink-soft dark:text-fog">
          Choose a subject to begin — every study session lives inside a subject.
        </p>

        {loading ? (
          <p className="text-sm text-ink-soft dark:text-fog">Loading subjects…</p>
        ) : error ? (
          <p className="text-sm text-error dark:text-error">Couldn't load subjects: {error}</p>
        ) : subjects.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="No subjects yet."
            description="Create a subject first, then you can start a study session about it."
            actionLabel="Create Subject"
            actionTo="/subjects"
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {subjects.map((subject) => {
              const Icon = getSubjectIcon(subject.icon)
              const color = subject.color || '#5B6EF5'
              return (
                <button key={subject.id} onClick={() => onPick(subject.id)} className="text-left">
                  <Card className="flex items-center gap-3 p-4 transition-colors hover:border-indigo/40">
                    <div
                      className="flex h-9 w-9 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${color}1A`, color }}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.75} />
                    </div>
                    <span className="text-sm font-medium">{subject.name}</span>
                  </Card>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
}

function SubjectChat({ subjectId, initialConversationId, initialMode }) {
  // Subject details are subject-domain data, not chat-specific behavior,
  // so this stays here rather than in useChat.
  const [subject, setSubject] = React.useState(null)
  // Pure layout/UI state — not chat data — also stays here.
  const [mobileSidebarOpen, setMobileSidebarOpen] = React.useState(false)
  const [deletingConversation, setDeletingConversation] = React.useState(null)
  // Sprint 8-16: Web Research is a distinct, non-persisted surface (see
  // research-service.js's "request-scoped, no migration" decision and
  // use-research.js's doc comment) — toggling it swaps ChatWindow for
  // ResearchPanel below rather than routing research turns through
  // useChat's persisted conversation state.
  const [researchMode, setResearchMode] = React.useState(false)
  // Sprint 8-23: Document Workspace. Off by default — this is an
  // additive mode, not a replacement for the existing Chat view (PRD:
  // "do not redesign the existing GUI globally"). Mutually distinct from
  // researchMode below (toggling one turns the other off) since both
  // repurpose the same right-hand pane's space; showing both at once
  // would leave no room for either to be useful.
  const [workspaceMode, setWorkspaceMode] = React.useState(false)

  const chat = useChat(subjectId)

  React.useEffect(() => {
    subjectsApi.getSubject(subjectId).then((d) => setSubject(d.subject)).catch(() => {})
  }, [subjectId])

  // Sprint 8-2: apply a deep-linked mode once, on arrival. Deliberately
  // not in a dependency-tracked effect keyed on initialMode — this
  // should set the starting mode for the session, not fight the
  // student's own selection if they change it afterward via
  // ExplanationModeSelector.
  React.useEffect(() => {
    if (initialMode) chat.setMode(initialMode)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sprint 8-1: once this subject's conversations have loaded, honor a
  // deep-linked conversationId (from unified search) by selecting it —
  // same effect as the user clicking it in ConversationSidebar. Only
  // fires once conversations are actually present, and only if the id
  // is one this subject really owns (an unrecognized/stale id is
  // silently ignored rather than erroring).
  React.useEffect(() => {
    if (!initialConversationId || chat.conversationsLoading) return
    if (chat.activeId === initialConversationId) return
    if (!chat.conversations.some((c) => c.id === initialConversationId)) return
    chat.selectConversation(initialConversationId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialConversationId, chat.conversationsLoading, chat.conversations])

  function handleSelect(id) {
    chat.selectConversation(id)
    setMobileSidebarOpen(false)
  }

  async function handleNew() {
    await chat.newConversation()
    setMobileSidebarOpen(false)
  }

  async function handleConfirmDelete() {
    await chat.deleteConversation(deletingConversation.id)
  }

  return (
    <>
      <Topbar title={subject ? `Chat · ${subject.name}` : 'AI Chat'} />
      <div className="flex h-[calc(100vh-4rem)]">
        <ConversationSidebar
          conversations={chat.conversations}
          activeId={chat.activeId}
          onSelect={handleSelect}
          onNew={handleNew}
          onDelete={setDeletingConversation}
          loading={chat.conversationsLoading}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center border-b border-ink/10 px-4 py-2 md:hidden dark:border-paper/10">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="flex items-center gap-1.5 text-sm text-ink-soft dark:text-fog"
            >
              <PanelLeft className="h-4 w-4" /> Study Sessions
            </button>
          </div>

          <ChatHeader
            subjectName={subject?.name}
            sessionTitle={chat.conversations.find((c) => c.id === chat.activeId)?.title}
            mode={chat.mode}
            onModeChange={chat.setMode}
            researchMode={researchMode}
            onToggleResearch={(next) => {
              setResearchMode(next)
              if (next) setWorkspaceMode(false)
            }}
            workspaceMode={workspaceMode}
            onToggleWorkspace={(next) => {
              setWorkspaceMode(next)
              if (next) {
                setResearchMode(false)
              } else {
                // Leaving the workspace returns chat to normal
                // subject-wide context (PRD §17) rather than leaving it
                // silently scoped to whatever material was last open.
                chat.setActiveMaterialId(null)
              }
            }}
          />

          {!researchMode && (chat.conversationsError || chat.sendError) && (
            <p className="mx-4 mt-3 rounded-lg bg-error-soft px-3 py-2 text-sm text-error dark:bg-error/15 dark:text-error">
              {chat.conversationsError || chat.sendError}
            </p>
          )}

          {researchMode ? (
            <ResearchPanel subjectId={subjectId} />
          ) : chat.messagesLoading ? (
            <div className="flex flex-1 items-center justify-center text-sm text-ink-soft dark:text-fog">
              Loading study session…
            </div>
          ) : workspaceMode ? (
            <div className="flex min-h-0 flex-1">
              <div className="w-[420px] shrink-0">
                <DocumentWorkspace
                  subjectId={subjectId}
                  selectedMaterialId={chat.activeMaterialId}
                  onMaterialChange={chat.setActiveMaterialId}
                  onAskAboutSelection={(prompt, selectedText) => chat.sendMessage(prompt, { selectedText })}
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <ChatWindow
                  messages={chat.messages}
                  onSend={chat.sendMessage}
                  disabled={chat.sending}
                  thinking={chat.thinking}
                  onRegenerate={chat.regenerate}
                  regenerating={chat.regenerating}
                />
              </div>
            </div>
          ) : (
            <ChatWindow
              messages={chat.messages}
              onSend={chat.sendMessage}
              disabled={chat.sending}
              thinking={chat.thinking}
              onRegenerate={chat.regenerate}
              regenerating={chat.regenerating}
            />
          )}
        </div>
      </div>

      <DeleteStudySessionDialog
        open={Boolean(deletingConversation)}
        onClose={() => setDeletingConversation(null)}
        onConfirm={handleConfirmDelete}
        title={deletingConversation?.title}
      />
    </>
  )
}
