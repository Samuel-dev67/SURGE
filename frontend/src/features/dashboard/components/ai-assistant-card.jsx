import { Link } from 'react-router-dom'
import { Sparkles, ArrowRight, Lightbulb, HelpCircle, Layers } from 'lucide-react'
import { Card } from '@/components/ui/card'

/**
 * Sprint 8-6: gives the AI side of the product a real presence on the
 * dashboard, not just a Quick Action tile. All three shortcuts route to
 * /chat, which (per pages/chat.jsx) shows a subject picker when no
 * subjectId is present — so "Explain a topic" etc. are honest links to a
 * real flow, not stand-ins for Quiz/Flashcards (those need a specific
 * material and intentionally aren't shortcut-able from here).
 */
const shortcuts = [
  { label: 'Ask a question', icon: HelpCircle, to: '/chat' },
  { label: 'Explain a topic', icon: Lightbulb, to: '/chat?mode=step-by-step' },
  { label: 'Review a subject', icon: Layers, to: '/subjects' },
]

export function AiAssistantCard() {
  return (
    <Card
      className="relative overflow-hidden border-creative/20 p-6"
      style={{
        backgroundImage:
          'linear-gradient(135deg, color-mix(in srgb, var(--color-indigo) 6%, transparent), color-mix(in srgb, var(--color-creative) 7%, transparent))',
      }}
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-paper"
            style={{ backgroundImage: 'linear-gradient(135deg, var(--color-indigo), var(--color-creative))' }}
          >
            <Sparkles className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="font-display text-lg">What do you want to study today?</h2>
            <p className="mt-1 max-w-md text-sm text-ink-soft dark:text-fog">
              Ask your AI study assistant about anything in your uploaded material — it answers
              using your own notes, with citations back to the source.
            </p>
          </div>
        </div>
        <Link
          to="/chat"
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-indigo px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-indigo-deep sm:self-center"
        >
          Open AI chat
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="mt-5 flex flex-wrap gap-2 border-t border-creative/10 pt-4">
        {shortcuts.map(({ label, icon: Icon, to }) => (
          <Link
            key={label}
            to={to}
            className="inline-flex items-center gap-1.5 rounded-full border border-creative/20 bg-paper px-3.5 py-1.5 text-xs font-medium text-ink-soft transition-colors hover:border-creative/40 hover:text-creative dark:bg-charcoal-raised dark:text-fog"
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </Link>
        ))}
      </div>
    </Card>
  )
}
