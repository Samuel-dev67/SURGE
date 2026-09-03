import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { AuthLoadingScreen } from './components/auth-loading'

export function GuestRoute() {
  const { user, loading } = useAuth()

  if (loading) return <AuthLoadingScreen />
  if (user) return <Navigate to="/dashboard" replace />
  return <Outlet />
}
