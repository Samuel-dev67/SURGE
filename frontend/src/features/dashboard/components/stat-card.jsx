import { Card } from '@/components/ui/card'

// Sprint 8-6.5: each stat gets one semantic accent color instead of the
// same indigo icon everywhere — subjects (focus), materials (calm),
// ready-to-study (energy), AI conversations (creative). Kept to the icon
// only, so the grid reads as "one card type, four small accents" rather
// than four differently-colored cards competing for attention.
const ACCENT_CLASSES = {
  focus: 'text-focus',
  calm: 'text-calm',
  attention: 'text-attention',
  energy: 'text-energy',
  creative: 'text-creative',
}

export function StatCard({ label, value, unit, icon: Icon, accent = 'focus' }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs uppercase tracking-wider text-ink-soft dark:text-fog">
          {label}
        </span>
        <Icon className={`h-4 w-4 ${ACCENT_CLASSES[accent] || ACCENT_CLASSES.focus}`} strokeWidth={1.75} />
      </div>
      <p className="mt-3 font-display text-3xl">
        {value}
        {unit && <span className="ml-1.5 text-base text-ink-soft dark:text-fog">{unit}</span>}
      </p>
    </Card>
  )
}
