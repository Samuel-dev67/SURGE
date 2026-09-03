import { motion } from 'framer-motion'
import { FolderKanban, MessagesSquare, FileStack, Search } from 'lucide-react'

const features = [
  {
    icon: FolderKanban,
    title: 'Organize by subject',
    description:
      'Every upload finds its place. Group notes, slides, and readings by subject instead of scattering them across folders.',
  },
  {
    icon: FileStack,
    title: 'Upload anything',
    description:
      'PDFs, slide decks, Word docs, plain notes — bring what you already have. No reformatting required.',
  },
  {
    icon: MessagesSquare,
    title: 'Chat with your material',
    description:
      'Ask a question about page 12 of your notes and get an answer grounded in what you actually uploaded — not a generic guess.',
  },
  {
    icon: Search,
    title: 'Find it instantly',
    description:
      'Search across every subject, file, and past conversation the moment you need it — not five folders deep.',
  },
]

export function Features() {
  return (
    <section id="features" className="border-t border-ink/10 px-6 py-24 dark:border-paper/10">
      <div className="mx-auto max-w-6xl">
        <div className="max-w-lg">
          <p className="font-mono text-xs uppercase tracking-wider text-indigo">What it does</p>
          <h2 className="mt-3 font-display text-3xl tracking-tight md:text-4xl">
            Everything you need, nothing you don't
          </h2>
        </div>

        <div className="mt-14 grid gap-px overflow-hidden rounded-panel border border-ink/10 bg-ink/10 sm:grid-cols-2 dark:border-paper/10 dark:bg-paper/10">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-80px' }}
              transition={{ duration: 0.4, delay: i * 0.05 }}
              className="bg-paper p-8 dark:bg-charcoal"
            >
              <f.icon className="h-5 w-5 text-indigo" strokeWidth={1.75} />
              <h3 className="mt-5 font-display text-lg">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft dark:text-fog">
                {f.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
