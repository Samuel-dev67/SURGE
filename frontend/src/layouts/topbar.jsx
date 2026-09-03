import { Sun, Moon } from 'lucide-react'
import { useTheme } from '@/hooks/use-theme'
import { useAuth } from '@/hooks/use-auth'
import { UserMenu } from './user-menu'

export function Topbar({ title }) {
  const { resolvedTheme, toggleTheme } = useTheme()
  const { user } = useAuth()

  return (
    <header className="flex h-16 items-center justify-between border-b border-ink/10 px-6 pl-16 md:pl-6 dark:border-paper/10">
      <h1 className="font-display text-lg">{title}</h1>
      <div className="flex items-center gap-2">
        <button
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/5 dark:text-fog dark:hover:bg-paper/10"
        >
          {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
        <UserMenu displayName={user?.user_metadata?.display_name} email={user?.email} />
      </div>
    </header>
  )
}
