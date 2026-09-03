import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function CTA() {
  return (
    <section className="border-t border-ink/10 px-6 py-24 dark:border-paper/10">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.4 }}
        className="mx-auto flex max-w-3xl flex-col items-center rounded-panel border border-ink/10 bg-paper-dim/60 px-8 py-16 text-center dark:border-paper/10 dark:bg-charcoal-raised"
      >
        <h2 className="max-w-md font-display text-3xl tracking-tight md:text-4xl">
          Your next study session could look different.
        </h2>
        <p className="mt-4 max-w-sm text-sm text-ink-soft dark:text-fog">
          Upload your first set of notes and see what StudyGen AI can do with it.
        </p>
        <Button variant="highlight" size="lg" className="group mt-8">
          Start studying free
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Button>
      </motion.div>
    </section>
  )
}
