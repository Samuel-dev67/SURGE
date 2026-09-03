import * as React from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  BookMarked,
  LayoutDashboard,
  Folder,
  MessageSquare,
  Search,
  UserRound,
  Menu,
  X,
  LineChart,
  CalendarDays,
} from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Sprint 8-6: grouped into conceptual sections (per the PRD's "Study" /
 * "Tools" split) purely for visual hierarchy — the route list itself is
 * unchanged from Sprint 8-5. Quiz/Flashcards aren't here because they
 * only exist as per-material routes (/materials/:id/quiz) with no
 * standalone destination.
 *
 * Sprint 8-8: this used to link to /settings, a "Coming Soon" stub route
 * that had no real page behind it — a dead-feeling link in permanent
 * nav. There's no dedicated settings page or settings to manage yet
 * (theme lives in the topbar toggle, not a settings screen), so rather
 * than keep advertising one, this points at the same real /profile page
 * user-menu.jsx already links to from the topbar avatar. Two paths to
 * one real page, not one path to a fake one.
 */
const groups = [
  {
    label: 'Study',
    items: [
      { label: 'Dashboard', icon: LayoutDashboard, to: '/dashboard' },
      { label: 'Subjects', icon: Folder, to: '/subjects' },
      { label: 'Chats', icon: MessageSquare, to: '/chat' },
      // Sprint 8-14: real study plans built from actual subjects/
      // materials/progress — see pages/study-plan-list.jsx.
      { label: 'Study Plan', icon: CalendarDays, to: '/study-plans' },
      // Sprint 8-13: real study-history/quiz/flashcard analytics, streak,
      // and weak-topic review — see pages/progress.jsx.
      { label: 'Progress', icon: LineChart, to: '/progress' },
    ],
  },
  {
    label: 'Tools',
    items: [
      { label: 'Search', icon: Search, to: '/search' },
      { label: 'Profile', icon: UserRound, to: '/profile' },
    ],
  },
]

function BrandMark() {
  return (
    <Link to="/dashboard" className="flex items-center gap-2 px-2 font-display text-lg font-medium">
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo text-paper">
        <BookMarked className="h-4 w-4" strokeWidth={2.25} />
      </span>
      StudyGen AI
    </Link>
  )
}

function SidebarNav({ onNavigate }) {
  const location = useLocation()
  return (
    <nav className="mt-8 flex flex-col gap-5">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="px-3 font-mono text-[10px] font-medium uppercase tracking-wider text-ink-soft/70 dark:text-fog/60">
            {group.label}
          </p>
          <div className="mt-2 flex flex-col gap-0.5">
            {group.items.map(({ label, icon: Icon, to }) => {
              const active = location.pathname === to
              return (
                <Link
                  key={label}
                  to={to}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                    active
                      ? 'bg-indigo/10 font-medium text-indigo'
                      : 'text-ink-soft hover:bg-ink/5 hover:text-ink dark:text-fog dark:hover:bg-paper/10 dark:hover:text-paper'
                  )}
                >
                  {active && (
                    <span className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-indigo" />
                  )}
                  <Icon className="h-4 w-4" strokeWidth={active ? 2.25 : 1.75} />
                  {label}
                </Link>
              )
            })}
          </div>
        </div>
      ))}
    </nav>
  )
}

/**
 * Authenticated app shell. Desktop: fixed left sidebar. Mobile: a
 * hamburger-triggered slide-in drawer reusing the same SidebarNav so the
 * active-route logic and link list exist in exactly one place.
 */
export function SidebarLayout({ children }) {
  const [mobileOpen, setMobileOpen] = React.useState(false)

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 flex-col border-r border-ink/10 bg-paper-dim/50 px-4 py-6 md:flex dark:border-paper/10 dark:bg-charcoal-raised">
        <BrandMark />
        <SidebarNav />
      </aside>

      <button
        onClick={() => setMobileOpen(true)}
        aria-label="Open menu"
        className="fixed left-4 top-3.5 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-ink/10 bg-paper text-ink-soft md:hidden dark:border-paper/10 dark:bg-charcoal dark:text-fog"
      >
        <Menu className="h-4 w-4" />
      </button>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="w-64 border-r border-ink/10 bg-paper-dim px-4 py-6 dark:border-paper/10 dark:bg-charcoal-raised">
            <div className="flex items-center justify-between">
              <BrandMark />
              <button
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="flex h-8 w-8 items-center justify-center text-ink-soft dark:text-fog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <SidebarNav onNavigate={() => setMobileOpen(false)} />
          </div>
          <div className="flex-1 bg-ink/30" onClick={() => setMobileOpen(false)} aria-hidden />
        </div>
      )}

      <main className="min-w-0 flex-1">{children}</main>
    </div>
  )
}
