import { BookOpen, Sparkles, MessageCircleQuestion, ListChecks } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'

const features = [
  { icon: MessageCircleQuestion, text: 'Ask questions about your uploaded notes.' },
  { icon: Sparkles, text: 'Choose your explanation style.' },
  { icon: BookOpen, text: 'Learn with examples.' },
  { icon: ListChecks, text: 'Study step-by-step.' },
]

// Sprint 8-7 — "AI Chat → Study Workflow" (brief section 11). Real
// prompts that reuse the existing chat/retrieval pipeline exactly as
// typed text would — no separate endpoint, no special-cased handling.
// Clicking one just calls the same onSend a typed message would.
const SUGGESTED_PROMPTS = [
  'Explain the main concepts',
  'Give me an exam-focused explanation',
  'Quiz me on this material',
  "Explain this like I'm a beginner",
  'What should I memorize?',
]

export function ChatWelcome({ onSend }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 text-center">
      <EmptyState icon={BookOpen} title="Ready to study?" description="Start a study session and ask anything." />
      <div className="mt-6 grid w-full max-w-sm gap-2.5">
        {features.map(({ icon: Icon, text }) => (
          <div
            key={text}
            className="flex items-center gap-2.5 rounded-lg bg-paper-dim/50 px-3.5 py-2.5 text-left text-sm text-ink-soft dark:bg-charcoal-raised dark:text-fog"
          >
            <Icon className="h-4 w-4 shrink-0 text-creative" strokeWidth={1.75} />
            {text}
          </div>
        ))}
      </div>

      {onSend && (
        <div className="mt-6 w-full max-w-sm">
          <p className="mb-2 text-xs uppercase tracking-wide text-ink-soft dark:text-fog">Try asking</p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {SUGGESTED_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onSend(prompt)}
                className="rounded-full border border-creative/25 bg-paper px-3 py-1.5 text-xs text-ink-soft transition-colors hover:border-creative/50 hover:text-creative dark:bg-charcoal-raised dark:text-fog"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
