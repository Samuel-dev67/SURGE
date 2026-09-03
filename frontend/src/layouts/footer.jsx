import { BookMarked } from 'lucide-react'

const columns = [
  {
    title: 'Product',
    links: ['Features', 'Why StudyGen', 'Roadmap'],
  },
  {
    title: 'Company',
    links: ['About', 'Contact'],
  },
  {
    title: 'Legal',
    links: ['Privacy', 'Terms'],
  },
]

export function Footer() {
  return (
    <footer className="border-t border-ink/10 dark:border-paper/10">
      <div className="mx-auto max-w-6xl px-6 py-14">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-5">
          <div className="col-span-2">
            <div className="flex items-center gap-2 font-display text-lg font-medium">
              <BookMarked className="h-5 w-5 text-indigo" strokeWidth={2} />
              StudyGen AI
            </div>
            <p className="mt-3 max-w-xs text-sm text-ink-soft dark:text-fog">
              Your personal AI learning companion — turn notes into understanding.
            </p>
          </div>

          {columns.map((col) => (
            <div key={col.title}>
              <p className="font-mono text-xs uppercase tracking-wider text-ink-soft dark:text-fog">
                {col.title}
              </p>
              <ul className="mt-4 space-y-3">
                {col.links.map((link) => (
                  <li key={link}>
                    <a href="#" className="text-sm text-ink-soft transition-colors hover:text-ink dark:text-fog dark:hover:text-paper">
                      {link}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-ink/10 pt-6 text-xs text-ink-soft dark:border-paper/10 dark:text-fog md:flex-row">
          <p>© {new Date().getFullYear()} StudyGen AI. All rights reserved.</p>
          <p className="font-mono">Built for students who study smarter.</p>
        </div>
      </div>
    </footer>
  )
}
