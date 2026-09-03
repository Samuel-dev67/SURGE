import { Navbar } from './navbar'
import { Footer } from './footer'

/**
 * Wraps public/marketing pages. Authenticated app pages (Sprint 2+) will
 * use SidebarLayout instead — kept separate since the nav chrome differs
 * (marketing nav vs. app sidebar), not a variant of the same layout.
 */
export function BaseLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  )
}
