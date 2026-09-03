import { EXPLANATION_MODES } from '../explanation-modes'
import { cn } from '@/lib/utils'

export function ExplanationModeSelector({ mode, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {EXPLANATION_MODES.map((m) => (
        <button
          key={m.key}
          type="button"
          onClick={() => onChange(m.key)}
          className={cn(
            'rounded-full px-3 py-1 text-xs font-medium transition-colors',
            mode === m.key
              ? 'bg-indigo text-white'
              : 'bg-ink/5 text-ink-soft hover:bg-ink/10 dark:bg-paper/10 dark:text-fog dark:hover:bg-paper/15'
          )}
        >
          {m.label}
        </button>
      ))}
    </div>
  )
}
