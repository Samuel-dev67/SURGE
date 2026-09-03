import { motion } from 'framer-motion'
import { Check, X } from 'lucide-react'

const rows = [
  { point: 'Remembers your subjects and files', studygen: true, chatbot: false, viewer: true },
  { point: 'Understands what your notes actually say', studygen: true, chatbot: false, viewer: false },
  { point: 'Explains concepts multiple ways', studygen: true, chatbot: true, viewer: false },
  { point: 'Built around studying, not general chat', studygen: true, chatbot: false, viewer: false },
]

export function WhyStudyGen() {
  return (
    <section id="why" className="px-6 py-24">
      <div className="mx-auto max-w-4xl">
        <div className="max-w-lg">
          <p className="font-mono text-xs uppercase tracking-wider text-indigo">Why StudyGen AI</p>
          <h2 className="mt-3 font-display text-3xl tracking-tight md:text-4xl">
            Not a chatbot. Not a PDF viewer.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-ink-soft dark:text-fog">
            General chatbots forget your material the moment the tab closes. PDF viewers
            never understood it in the first place. StudyGen AI is built around the one
            thing that actually matters here — your material, kept organized and ready
            to talk about.
          </p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.4 }}
          className="mt-12 overflow-hidden rounded-panel border border-ink/10 dark:border-paper/10"
        >
          <div className="grid grid-cols-4 border-b border-ink/10 bg-paper-dim/60 px-6 py-4 font-mono text-xs uppercase tracking-wider text-ink-soft dark:border-paper/10 dark:bg-charcoal-raised dark:text-fog">
            <span className="col-span-2">Capability</span>
            <span className="text-center">StudyGen</span>
            <span className="text-center">Generic tools</span>
          </div>
          {rows.map((row) => (
            <div
              key={row.point}
              className="grid grid-cols-4 items-center border-b border-ink/10 px-6 py-4 text-sm last:border-b-0 dark:border-paper/10"
            >
              <span className="col-span-2 text-ink-soft dark:text-fog">{row.point}</span>
              <span className="flex justify-center">
                {row.studygen ? (
                  <Check className="h-4 w-4 text-indigo" />
                ) : (
                  <X className="h-4 w-4 text-ink-soft/40" />
                )}
              </span>
              <span className="flex justify-center">
                {row.chatbot || row.viewer ? (
                  <Check className="h-4 w-4 text-ink-soft/50" />
                ) : (
                  <X className="h-4 w-4 text-ink-soft/40" />
                )}
              </span>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  )
}
