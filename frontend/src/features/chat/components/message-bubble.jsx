import * as React from 'react'
import { User, Sparkles, Copy, Check, RefreshCw, BookOpen } from 'lucide-react'
import { cn, copyToClipboard } from '@/lib/utils'
import { MarkdownContent } from './markdown-content'

// Lightweight source list for an assistant reply. Deliberately shows only
// what's useful for a student to know where an answer came from — the
// excerpt number and, if we could resolve it, the material's filename.
// Internal fields (materialId, subjectId, chunkIndex, similarity) are
// never surfaced here.
function CitationList({ citations }) {
  if (!citations || citations.length === 0) return null

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 self-start">
      {citations.map((c) => (
        <span
          key={c.excerptNumber}
          className="inline-flex items-center gap-1 rounded-full bg-paper-dim/60 px-2 py-0.5 text-[11px] text-ink-soft dark:bg-charcoal-raised dark:text-fog"
        >
          <BookOpen className="h-3 w-3" />
          Study Excerpt {c.excerptNumber}
          {c.materialName ? <span className="text-ink-soft/70 dark:text-fog/70">· {c.materialName}</span> : null}
        </span>
      ))}
    </div>
  )
}

export function MessageBubble({ role, content, streaming, citations, onRegenerate, regenerating }) {
  const [copyStatus, setCopyStatus] = React.useState('idle') // idle | copied | failed
  const isUser = role === 'user'

  async function handleCopyResponse() {
    const ok = await copyToClipboard(content)
    setCopyStatus(ok ? 'copied' : 'failed')
    setTimeout(() => setCopyStatus('idle'), 1500)
  }

  return (
    <div className={cn('group flex gap-3', isUser && 'flex-row-reverse')}>
      <div
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
          isUser ? 'bg-ink/10 text-ink dark:bg-paper/10 dark:text-paper' : 'bg-creative/10 text-creative'
        )}
      >
        {isUser ? <User className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
      </div>

      <div className={cn('flex max-w-[75%] flex-col', isUser && 'items-end')}>
        <div
          className={cn(
            'rounded-panel px-4 py-3 text-sm leading-relaxed',
            isUser ? 'bg-indigo text-white' : 'bg-paper-dim/60 dark:bg-charcoal-raised'
          )}
        >
          {isUser || streaming ? (
            // Plain text for: all user messages (never markdown), and
            // assistant messages still streaming (avoids re-parsing
            // markdown on every chunk, which is both wasteful and visibly
            // jumpy). Markdown kicks in once the message is finalized.
            <p className="whitespace-pre-wrap">{content}</p>
          ) : (
            <MarkdownContent content={content} />
          )}
        </div>

        {!isUser && !streaming && <CitationList citations={citations} />}

        {!isUser && !streaming && content && (
          <div className="mt-1 flex items-center gap-1 self-start opacity-0 transition-opacity group-hover:opacity-100">
            <button
              onClick={handleCopyResponse}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-ink-soft transition-colors hover:bg-ink/5 dark:text-fog dark:hover:bg-paper/10"
            >
              {copyStatus === 'copied' ? (
                <>
                  <Check className="h-3 w-3" /> Copied
                </>
              ) : copyStatus === 'failed' ? (
                "Couldn't copy"
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Copy response
                </>
              )}
            </button>

            {onRegenerate && (
              <button
                onClick={onRegenerate}
                disabled={regenerating}
                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-ink-soft transition-colors hover:bg-ink/5 disabled:opacity-50 dark:text-fog dark:hover:bg-paper/10"
              >
                <RefreshCw className={cn('h-3 w-3', regenerating && 'animate-spin')} />
                {regenerating ? 'Regenerating…' : 'Regenerate'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
