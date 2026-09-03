import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { UserRound } from 'lucide-react'
import { Topbar } from '@/layouts/topbar'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/use-auth'
import { apiFetch } from '@/lib/api'
import { logoutAccount } from '@/features/auth/auth-actions'

/**
 * Sprint 8-8: now wrapped in SidebarLayout/Topbar like every other
 * authenticated page (see App.jsx) — this was previously a standalone
 * full-screen route with no sidebar or topbar, which was a reasonable
 * design when the only way here was the topbar avatar menu, but became a
 * navigation dead-end once the sidebar's "Profile" link (see
 * layouts/sidebar-layout.jsx) started sending people here directly.
 */
export function ProfilePage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [profile, setProfile] = React.useState(null)
  const [error, setError] = React.useState(null)
  const [loadingProfile, setLoadingProfile] = React.useState(true)

  React.useEffect(() => {
    apiFetch('/api/auth/me')
      .then((data) => setProfile(data.profile))
      .catch((err) => setError(err.message))
      .finally(() => setLoadingProfile(false))
  }, [])

  async function handleLogout() {
    await logoutAccount()
    navigate('/login', { replace: true })
  }

  return (
    <>
      <Topbar title="Profile" />
      <div className="mx-auto flex max-w-lg flex-col items-center px-6 py-16 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-indigo/10 text-indigo">
          <UserRound className="h-7 w-7" />
        </div>

        {loadingProfile ? (
          <p className="mt-5 text-sm text-ink-soft dark:text-fog">Loading your profile…</p>
        ) : (
          <>
            <h1 className="mt-5 font-display text-2xl">{profile?.display_name || 'Your profile'}</h1>
            <p className="mt-1 text-sm text-ink-soft dark:text-fog">{user?.email}</p>
          </>
        )}

        {error && (
          <p className="mt-3 max-w-sm text-sm text-error dark:text-error">
            Couldn't load profile details: {error}
          </p>
        )}

        <p className="mt-6 max-w-sm text-sm text-ink-soft dark:text-fog">
          Account settings beyond your name and email aren't available yet — for now, this page covers
          your profile info and signing out.
        </p>

        <Button variant="outline" className="mt-8" onClick={handleLogout}>
          Log out
        </Button>
      </div>
    </>
  )
}
