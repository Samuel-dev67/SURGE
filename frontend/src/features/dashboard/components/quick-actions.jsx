import { Link } from 'react-router-dom'
import { UploadCloud, FolderPlus, MessageSquarePlus, Search } from 'lucide-react'
import { Card } from '@/components/ui/card'

/**
 * Sprint 8-6: every action here must land on a real, working destination
 * — no dead links. Upload previously pointed at /materials/upload, a
 * "coming soon" placeholder route; upload is actually a per-subject
 * dialog (UploadDialog, opened from SubjectDetailPage), so it now points
 * at /subjects instead, which is the real first step of that flow.
 */
// Sprint 8-6.5: each action gets its own semantic accent (icon chip +
// hover border) instead of all four sharing indigo — makes the grid
// scannable at a glance while staying inside the same six-color system.
const actions = [
  {
    label: 'Upload study material',
    description: 'Add a PDF, slide deck, or notes to a subject',
    icon: UploadCloud,
    to: '/subjects',
    accent: 'calm',
  },
  {
    label: 'Create subject',
    description: 'Organize your material by course',
    icon: FolderPlus,
    to: '/subjects',
    accent: 'focus',
  },
  {
    label: 'Ask AI',
    description: 'Chat, get an explanation, or review a topic',
    icon: MessageSquarePlus,
    to: '/chat',
    accent: 'creative',
  },
  {
    label: 'Search your notes',
    description: 'Find anything across every subject',
    icon: Search,
    to: '/search',
    accent: 'energy',
  },
]

const ACCENT_CLASSES = {
  focus: { chip: 'bg-focus/10 text-focus', hover: 'hover:border-focus/40' },
  calm: { chip: 'bg-calm/10 text-calm', hover: 'hover:border-calm/40' },
  energy: { chip: 'bg-energy/10 text-energy', hover: 'hover:border-energy/40' },
  creative: { chip: 'bg-creative/10 text-creative', hover: 'hover:border-creative/40' },
}

export function QuickActions() {
  return (
    <div>
      <p className="font-mono text-xs uppercase tracking-wider text-ink-soft dark:text-fog">
        Quick actions
      </p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {actions.map(({ label, description, icon: Icon, to, accent }) => {
          const { chip, hover } = ACCENT_CLASSES[accent] || ACCENT_CLASSES.focus
          return (
            <Link key={label} to={to}>
              <Card className={`h-full p-5 transition-all hover:-translate-y-0.5 hover:shadow-sm ${hover}`}>
                <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${chip}`}>
                  <Icon className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <p className="mt-4 text-sm font-medium">{label}</p>
                <p className="mt-1 text-xs text-ink-soft dark:text-fog">{description}</p>
              </Card>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
