import * as React from 'react'
import { Globe } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { MessageInput } from '@/features/chat/components/message-input'
import { useResearch } from '../hooks/use-research'
import { ResearchEntry } from './research-entry'

const BOTTOM_THRESHOLD_PX = 80

/**
 * Web Research entry point (Part 13), rendered inside the Chat page
 * (chat.jsx) in place of the normal ChatWindow when Research Mode is
 * toggled on — reusing Chat's layout and the shared MessageInput
 * component rather than building a second chat application (Part 13's
 * explicit "do not create a completely separate chat application").
 *
 * Deliberately its own scrolling list of research turns (via
 * useResearch), not mixed into useChat's persisted `messages` array —
 * see use-research.js's doc comment for why.
 */
export function ResearchPanel({ subjectId }) {
  const research = useResearch(subjectId)
  const containerRef = React.useRef(null)
  const bottomRef = React.useRef(null)

  React.useEffect(() => {
    const el = containerRef.current
    const nearBottom = el ? el.scrollHeight - el.scrollTop - el.clientHeight < BOTTOM_THRESHOLD_PX : true
    if (nearBottom) bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [research.entries])

  return (
    <div className="flex h-full flex-col">
      <div ref={containerRef} className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
        {research.entries.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center">
            <EmptyState
              icon={Globe}
              title="Ask about anything current"
              description="Web Research searches live sources and grounds the answer in them — clearly separate from your uploaded material."
            />
            <p className="mt-2 max-w-xs text-center text-xs text-ink-soft dark:text-fog">
              This uses external sources from the web, in addition to your uploaded study material.
            </p>
          </div>
        ) : (
          research.entries.map((entry) => <ResearchEntry key={entry.id} entry={entry} onRetry={research.retry} />)
        )}
        <div ref={bottomRef} />
      </div>

      <MessageInput onSend={research.ask} disabled={research.asking} />
    </div>
  )
}
