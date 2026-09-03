import * as React from 'react'
import { Link } from 'react-router-dom'
import { Menu, X, Sun, Moon, BookMarked } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/hooks/use-theme'
import { useAuth } from '@/hooks/use-auth'

const navLinks = [
  { label: 'Features', href: '#features' },
  { label: 'Why StudyGen', href: '#why' },
]

export function Navbar() {
  const { resolvedTheme, toggleTheme } = useTheme()
  const { user } = useAuth()
  const [open, setOpen] = React.useState(false)

  return (
    <header className="sticky top-0 z-50 border-b border-ink/10 bg-paper/80 backdrop-blur-md dark:border-paper/10 dark:bg-charcoal/80">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link to="/" className="flex items-center gap-2 font-display text-lg font-medium">
          <BookMarked className="h-5 w-5 text-indigo" strokeWidth={2} />
          StudyGen AI
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-sm text-ink-soft transition-colors hover:text-ink dark:text-fog dark:hover:text-paper"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <button
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/5 dark:text-fog dark:hover:bg-paper/10"
          >
            {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          {user ? (
            <Button as={Link} to="/dashboard" variant="ghost" size="sm">Dashboard</Button>
          ) : (
            <>
              <Button as={Link} to="/login" variant="ghost" size="sm">Log in</Button>
              <Button as={Link} to="/register" variant="primary" size="sm">Get started</Button>
            </>
          )}
        </div>

        <button
          className="flex h-9 w-9 items-center justify-center md:hidden"
          onClick={() => setOpen((o) => !o)}
          aria-label="Toggle menu"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-ink/10 px-6 py-4 md:hidden dark:border-paper/10">
          <nav className="flex flex-col gap-4">
            {navLinks.map((link) => (
              <a key={link.href} href={link.href} className="text-sm text-ink-soft dark:text-fog">
                {link.label}
              </a>
            ))}
            <div className="mt-2 flex items-center gap-3">
              {user ? (
                <Button as={Link} to="/dashboard" variant="ghost" size="sm" className="flex-1">Dashboard</Button>
              ) : (
                <>
                  <Button as={Link} to="/login" variant="ghost" size="sm" className="flex-1">Log in</Button>
                  <Button as={Link} to="/register" variant="primary" size="sm" className="flex-1">Get started</Button>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  )
}
