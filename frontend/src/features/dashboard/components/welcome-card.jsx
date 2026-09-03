function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/** Sprint 8-6: subtitle now reflects real counts when they're known
 *  (see dashboard.jsx), instead of the same static line regardless of
 *  whether the person has anything uploaded yet. */
function getSubtitle({ subjectCount, materialCount }) {
  if (subjectCount === null || materialCount === null) return "Here's where you left off."
  if (subjectCount === 0) return 'Create a subject to start organizing your study material.'
  const subjectLabel = `${subjectCount} ${subjectCount === 1 ? 'subject' : 'subjects'}`
  const materialLabel = `${materialCount} ${materialCount === 1 ? 'material' : 'materials'}`
  return `You're tracking ${subjectLabel} and ${materialLabel}. Here's where you left off.`
}

/**
 * Sprint 8-6.5: a very subtle blue → pink wash behind the greeting —
 * just enough to signal "this app has color" the moment the dashboard
 * loads, without competing with the text. Text stays plain ink/paper for
 * contrast; only the background carries the gradient.
 */
export function WelcomeCard({ displayName, subjectCount = null, materialCount = null }) {
  return (
    <div
      className="rounded-panel px-6 py-6"
      style={{
        backgroundImage:
          'linear-gradient(120deg, color-mix(in srgb, var(--color-indigo) 6%, transparent), color-mix(in srgb, var(--color-creative) 5%, transparent) 65%, transparent 100%)',
      }}
    >
      <h1 className="font-display text-2xl md:text-3xl">
        {getGreeting()}, {displayName || 'there'} 👋
      </h1>
      <p className="mt-1 text-sm text-ink-soft dark:text-fog">
        {getSubtitle({ subjectCount, materialCount })}
      </p>
    </div>
  )
}
