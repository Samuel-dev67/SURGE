import * as React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LogOut, User } from 'lucide-react'
import { logoutAccount } from '@/features/auth/auth-actions'
import { getInitials } from '@/lib/utils'

export function UserMenu({ displayName, email }) {
  const [open, setOpen] = React.useState(false)
  const navigate = useNavigate()
  const menuRef = React.useRef(null)

  React.useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  async function handleLogout() {
    await logoutAccount()
    navigate('/login', { replace: true })
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Open user menu"
        aria-expanded={open}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo/10 text-sm font-medium text-indigo transition-colors hover:bg-indigo/20"
      >
        {getInitials(displayName || email)}
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-20 w-48 overflow-hidden rounded-lg border border-ink/10 bg-paper py-1.5 shadow-lg dark:border-paper/10 dark:bg-charcoal-raised">
          {email && (
            <p className="truncate px-3.5 py-2 text-xs text-ink-soft dark:text-fog">{email}</p>
          )}
          <Link
            to="/profile"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-3.5 py-2 text-sm text-ink transition-colors hover:bg-ink/5 dark:text-paper dark:hover:bg-paper/10"
          >
            <User className="h-4 w-4" />
            Profile
          </Link>
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-sm text-ink transition-colors hover:bg-ink/5 dark:text-paper dark:hover:bg-paper/10"
          >
            <LogOut className="h-4 w-4" />
            Log out
          </button>
        </div>
      )}
    </div>
  )
}
