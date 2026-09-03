import { Globe, RefreshCw, AlertCircle } from 'lucide-react'
import { MarkdownContent } from '@/features/chat/components/markdown-content'
import { ResearchSourceList } from './research-source-list'

/**
 * Renders one research turn in whichever of its states it's currently
 * in — loading, error (with retry), "no reliable sources" (Part 15's
 * honest empty state, never a fabricated answer), or a completed answer
 * with its Source Panel. Mirrors message-bubble.jsx's user-question
 * bubble for visual consistency with the rest of Chat, but is otherwise
 * its own thing — Web Research answers are one-shot, not part of the
 * persisted conversation thread (see use-research.js).
 */
export function ResearchEntry({ entry, onRetry }) {
  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <p className="max-w-[75%] rounded-panel bg-indigo px-4 py-3 text-sm leading-relaxed text-white">
          {entry.query}
        </p>
      </div>

      <div className="flex gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-creative/10 text-creative">
          <Globe className="h-4 w-4" />
        </div>

        <div className="max-w-[75%] flex-1">
          {entry.status === 'loading' && (
            <div className="flex items-center gap-2 rounded-panel bg-paper-dim/60 px-4 py-3 dark:bg-charcoal-raised">
              <span className="text-sm text-ink-soft dark:text-fog">Searching the web and generating an answer</span>
              <span className="flex gap-0.5">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="h-1 w-1 animate-bounce rounded-full bg-ink-soft/60 dark:bg-fog/60"
                    style={{ animationDelay: `${i * 0.15}s` }}
                  />
                ))}
              </span>
            </div>
          )}

          {entry.status === 'error' && (
            <div className="rounded-panel border border-error/30 bg-error-soft px-4 py-3 text-sm text-error dark:border-error/40 dark:bg-error/15 dark:text-error">
              <p className="flex items-center gap-1.5 font-medium">
                <AlertCircle className="h-4 w-4 shrink-0" /> {entry.errorMessage}
              </p>
              <button
                onClick={() => onRetry(entry.id)}
                className="mt-2 flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium underline-offset-2 hover:underline"
              >
                <RefreshCw className="h-3 w-3" /> Try again
              </button>
            </div>
          )}

          {entry.status === 'done' && entry.noSourcesFound && (
            <div className="rounded-panel bg-paper-dim/60 px-4 py-3 text-sm text-ink-soft dark:bg-charcoal-raised dark:text-fog">
              No reliable sources were found for this question. Try rephrasing it, or ask something more specific.
            </div>
          )}

          {entry.status === 'done' && !entry.noSourcesFound && (
            <div className="rounded-panel bg-paper-dim/60 px-4 py-3 text-sm leading-relaxed dark:bg-charcoal-raised">
              <MarkdownContent content={entry.answer} />
              <ResearchSourceList webSources={entry.webSources} materialCitations={entry.materialCitations} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
