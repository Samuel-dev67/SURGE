import { Sparkles } from 'lucide-react'

export function ThinkingIndicator() {
  return (
    <div className="flex gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-creative/10 text-creative">
        <Sparkles className="h-4 w-4" />
      </div>
      <div className="flex items-center gap-2 rounded-panel bg-paper-dim/60 px-4 py-3 dark:bg-charcoal-raised">
        <span className="text-sm text-ink-soft dark:text-fog">StudyGen AI is thinking</span>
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
    </div>
  )
}
