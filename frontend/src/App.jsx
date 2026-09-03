import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import { ThemeProvider } from '@/hooks/use-theme'
import { AuthProvider } from '@/hooks/use-auth'
import { BaseLayout } from '@/layouts/base-layout'
import { SidebarLayout } from '@/layouts/sidebar-layout'
import { AuthLoadingScreen } from '@/features/auth/components/auth-loading'
import { ProtectedRoute } from '@/features/auth/protected-route'
import { GuestRoute } from '@/features/auth/guest-route'

// Sprint 8-22 (Performance): every route page below was previously a
// static import, so the initial bundle shipped Quiz/Flashcards/Notes/
// Visual Explain/Study Plans/etc. in full even though a given session
// only ever visits a handful of them. Converting to React.lazy means
// each page's code is fetched on first navigation to it instead —
// same pages, same behavior, smaller first-load bundle. The landing
// page stays a static import since it's the very first thing an
// unauthenticated visitor sees and should not show a loading flicker.
import { LandingPage } from '@/pages/landing'
const LoginPage = lazy(() => import('@/pages/login').then((m) => ({ default: m.LoginPage })))
const RegisterPage = lazy(() => import('@/pages/register').then((m) => ({ default: m.RegisterPage })))
const ForgotPasswordPage = lazy(() =>
  import('@/pages/forgot-password').then((m) => ({ default: m.ForgotPasswordPage }))
)
const ResetPasswordPage = lazy(() =>
  import('@/pages/reset-password').then((m) => ({ default: m.ResetPasswordPage }))
)
const ProfilePage = lazy(() => import('@/pages/profile').then((m) => ({ default: m.ProfilePage })))
const DashboardPage = lazy(() => import('@/pages/dashboard').then((m) => ({ default: m.DashboardPage })))
const ProgressPage = lazy(() => import('@/pages/progress').then((m) => ({ default: m.ProgressPage })))
const StudyPlansPage = lazy(() => import('@/pages/study-plan-list').then((m) => ({ default: m.StudyPlansPage })))
const StudyPlanNewPage = lazy(() =>
  import('@/pages/study-plan-new').then((m) => ({ default: m.StudyPlanNewPage }))
)
const StudyPlanDetailPage = lazy(() =>
  import('@/pages/study-plan-detail').then((m) => ({ default: m.StudyPlanDetailPage }))
)
const SubjectsPage = lazy(() => import('@/pages/subjects').then((m) => ({ default: m.SubjectsPage })))
const SubjectDetailPage = lazy(() =>
  import('@/pages/subject-detail').then((m) => ({ default: m.SubjectDetailPage }))
)
const MaterialDetailPage = lazy(() =>
  import('@/pages/material-detail').then((m) => ({ default: m.MaterialDetailPage }))
)
const SmartStudyPage = lazy(() => import('@/pages/smart-study').then((m) => ({ default: m.SmartStudyPage })))
const VisualExplainPage = lazy(() =>
  import('@/pages/visual-explain').then((m) => ({ default: m.VisualExplainPage }))
)
const QuizPage = lazy(() => import('@/pages/quiz').then((m) => ({ default: m.QuizPage })))
const FlashcardsPage = lazy(() => import('@/pages/flashcards').then((m) => ({ default: m.FlashcardsPage })))
const NotesPage = lazy(() => import('@/pages/notes').then((m) => ({ default: m.NotesPage })))
const ChatPage = lazy(() => import('@/pages/chat').then((m) => ({ default: m.ChatPage })))
const SearchPage = lazy(() => import('@/pages/search').then((m) => ({ default: m.SearchPage })))

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Suspense fallback={<AuthLoadingScreen />}>
        <Routes>
          <Route
            path="/"
            element={
              <BaseLayout>
                <LandingPage />
              </BaseLayout>
            }
          />

          {/* Guest-only: logged-in users are redirected to /dashboard */}
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Route>

          {/* Reset password is reachable regardless of prior auth state —
              Supabase itself establishes a temporary recovery session from
              the emailed link, so this intentionally isn't behind GuestRoute. */}
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Protected: unauthenticated users are redirected to /login */}
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<SidebarLayout><DashboardPage /></SidebarLayout>} />
            <Route path="/progress" element={<SidebarLayout><ProgressPage /></SidebarLayout>} />
            <Route path="/study-plans" element={<SidebarLayout><StudyPlansPage /></SidebarLayout>} />
            <Route path="/study-plans/new" element={<SidebarLayout><StudyPlanNewPage /></SidebarLayout>} />
            <Route path="/study-plans/:id" element={<SidebarLayout><StudyPlanDetailPage /></SidebarLayout>} />
            <Route path="/profile" element={<SidebarLayout><ProfilePage /></SidebarLayout>} />

            {/* Subjects: real pages as of Sprint 4 */}
            <Route path="/subjects" element={<SidebarLayout><SubjectsPage /></SidebarLayout>} />
            <Route path="/subjects/:id" element={<SidebarLayout><SubjectDetailPage /></SidebarLayout>} />

            {/* Material Viewer: real page as of Sprint 8-2 */}
            <Route path="/materials/:id" element={<SidebarLayout><MaterialDetailPage /></SidebarLayout>} />

            {/* Smart Study: real page as of Sprint 8-12 */}
            <Route path="/materials/:id/smart-study" element={<SidebarLayout><SmartStudyPage /></SidebarLayout>} />

            {/* Visual Learning: real page as of Sprint 8-15 */}
            <Route path="/materials/:id/visual" element={<SidebarLayout><VisualExplainPage /></SidebarLayout>} />

            {/* Quiz Generator: real page as of Sprint 8-4 */}
            <Route path="/materials/:id/quiz" element={<SidebarLayout><QuizPage /></SidebarLayout>} />

            {/* Flashcard Generator: real page as of Sprint 8-5 */}
            <Route path="/materials/:id/flashcards" element={<SidebarLayout><FlashcardsPage /></SidebarLayout>} />

            {/* Rich Notes: real page as of Sprint 8-11 */}
            <Route path="/materials/:id/notes" element={<SidebarLayout><NotesPage /></SidebarLayout>} />

            {/* Chat: real UI as of Sprint 6B-1, connected to the backend
                (streaming replies + retrieval) since Sprint 7C/7D. */}
            <Route path="/chat" element={<SidebarLayout><ChatPage /></SidebarLayout>} />

            {/* Search: real UI as of Sprint 8-1. */}
            <Route path="/search" element={<SidebarLayout><SearchPage /></SidebarLayout>} />
          </Route>
        </Routes>
        </Suspense>
      </AuthProvider>
    </ThemeProvider>
  )
}

export default App
