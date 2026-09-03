import { Clock, Loader2, CheckCircle2, AlertCircle } from 'lucide-react'
import { Badge } from './badge'

/**
 * Single source of truth for how `study_materials.processing_status`
 * (pending | processing | completed | failed — see
 * document-processing-service.js) is represented in the UI. Sprint 8-6
 * introduces this so MaterialCard, the Material detail page, and the new
 * Dashboard "Recent materials" list all render the same icon/label/color
 * for a given status instead of three slightly different inline
 * implementations.
 *
 * Sprint 8-6.5: "processing" now maps to the `energy` (orange) variant
 * instead of `info` (blue), and "pending" now maps to `attention`
 * (yellow) instead of `neutral` — matching the sprint's own status
 * mapping (pending/queued = attention, processing = energy) and freeing
 * blue to mean "focus/primary" app-wide. Label text still communicates
 * the state on its own, so this is a color refinement, not a new signal.
 */
const STATUS_MAP = {
  pending: { label: 'Queued', icon: Clock, variant: 'attention' },
  processing: { label: 'Processing…', icon: Loader2, variant: 'energy', spin: true },
  completed: { label: 'Ready', icon: CheckCircle2, variant: 'success' },
  failed: { label: 'Failed', icon: AlertCircle, variant: 'error' },
}

export function StatusBadge({ status, className }) {
  const entry = STATUS_MAP[status]
  if (!entry) return null
  const Icon = entry.icon
  return (
    <Badge variant={entry.variant} className={className}>
      <Icon className={`h-3 w-3 ${entry.spin ? 'animate-spin' : ''}`} />
      {entry.label}
    </Badge>
  )
}
