import { Hero } from '@/features/landing/hero'
import { Features } from '@/features/landing/features'
import { WhyStudyGen } from '@/features/landing/why-studygen'
import { CTA } from '@/features/landing/cta'

export function LandingPage() {
  return (
    <>
      <Hero />
      <Features />
      <WhyStudyGen />
      <CTA />
    </>
  )
}
