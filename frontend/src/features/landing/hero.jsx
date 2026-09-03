import { motion } from 'framer-motion'
import { ArrowRight, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * Signature moment: the highlighter stroke animates across "understand it"
 * on load, like a highlighter physically marking a textbook line. This is
 * the one bold gesture the page spends its boldness on — everything else
 * stays quiet by design.
 */
export function Hero() {
  return (
    <section className="relative overflow-hidden px-6 pt-20 pb-24 md:pt-28 md:pb-32">
      <div className="mx-auto max-w-3xl text-center">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="inline-flex items-center gap-2 rounded-full border border-ink/10 px-3 py-1 font-mono text-xs text-ink-soft dark:border-paper/15 dark:text-fog"
        >
          <Sparkles className="h-3 w-3" />
          Built for exam season
        </motion.div>

        <h1 className="mt-6 font-display text-4xl leading-[1.1] tracking-tight md:text-6xl">
          <motion.span
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="block"
          >
            Upload your notes.
          </motion.span>
          <motion.span
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="relative mt-2 inline-block"
          >
            <span className="relative z-10">Actually understand it.</span>
            <motion.span
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.7, delay: 0.65, ease: [0.65, 0, 0.35, 1] }}
              style={{ transformOrigin: 'left' }}
              className="absolute inset-x-0 bottom-1 -z-0 h-[0.4em] origin-left bg-highlighter/80"
            />
          </motion.span>
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="mx-auto mt-6 max-w-xl text-balance text-base text-ink-soft md:text-lg dark:text-fog"
        >
          StudyGen AI turns your PDFs, slides, and notes into something you can talk to —
          ask questions, get concepts explained your way, and walk into exams
          having actually studied.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row"
        >
          <Button variant="highlight" size="lg" className="group">
            Start studying free
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Button>
          <Button variant="outline" size="lg">See how it works</Button>
        </motion.div>
      </div>

      {/* Ambient backdrop — quiet, not competing with the headline */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[32rem] bg-[radial-gradient(ellipse_at_top,var(--color-indigo)_0%,transparent_55%)] opacity-[0.06]"
      />
    </section>
  )
}
