import * as React from 'react'
import { ArrowDown } from 'lucide-react'
import { ChatWelcome } from './chat-welcome'
import { MessageBubble } from './message-bubble'
import { MessageInput } from './message-input'
import { ThinkingIndicator } from './thinking-indicator'

const BOTTOM_THRESHOLD_PX = 80

export function ChatWindow({ messages, onSend, disabled, thinking, onRegenerate, regenerating }) {
  const containerRef = React.useRef(null)
  const bottomRef = React.useRef(null)
  const [isNearBottom, setIsNearBottom] = React.useState(true)
  const [showJumpButton, setShowJumpButton] = React.useState(false)

  function checkNearBottom() {
    const el = containerRef.current
    if (!el) return true
    return el.scrollHeight - el.scrollTop - el.clientHeight < BOTTOM_THRESHOLD_PX
  }

  function handleScroll() {
    const nearBottom = checkNearBottom()
    setIsNearBottom(nearBottom)
    if (nearBottom) setShowJumpButton(false)
  }

  function jumpToBottom() {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    setIsNearBottom(true)
    setShowJumpButton(false)
  }

  // Auto-scroll only while the user is already near the bottom. If
  // they've scrolled up to read earlier messages, new content (streamed
  // chunks or the thinking indicator) surfaces the jump button instead of
  // yanking their scroll position.
  React.useEffect(() => {
    if (isNearBottom) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    } else if (messages.length > 0 || thinking) {
      setShowJumpButton(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, thinking])

  // Regenerate only applies to the latest assistant message, and only
  // once it's finalized (not the in-progress streaming bubble).
  const lastIndex = messages.length - 1

  return (
    <div className="relative flex h-full flex-col">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 space-y-5 overflow-y-auto px-6 py-6"
      >
        {messages.length === 0 && !thinking ? (
          <ChatWelcome onSend={onSend} />
        ) : (
          <>
            {messages.map((m, i) => {
              const isLatestAssistant = m.role === 'assistant' && i === lastIndex && !m.streaming
              return (
                <MessageBubble
                  key={m.id}
                  role={m.role}
                  content={m.content}
                  streaming={m.streaming}
                  citations={m.citations}
                  onRegenerate={isLatestAssistant ? onRegenerate : undefined}
                  regenerating={isLatestAssistant && regenerating}
                />
              )
            })}
            {thinking && <ThinkingIndicator />}
          </>
        )}
        <div ref={bottomRef} />
      </div>

      {showJumpButton && (
        <button
          onClick={jumpToBottom}
          className="absolute bottom-24 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-xs font-medium text-paper shadow-lg transition-colors hover:bg-ink/90 dark:bg-paper dark:text-ink"
        >
          <ArrowDown className="h-3 w-3" /> New response
        </button>
      )}

      <MessageInput onSend={onSend} disabled={disabled} />
    </div>
  )
}
