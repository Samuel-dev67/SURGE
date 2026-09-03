function Block({ className }) {
  return <div className={`animate-pulse rounded-panel bg-ink/5 dark:bg-paper/5 ${className}`} />
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-8">
      <Block className="h-8 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Block key={i} className="h-24" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Block key={i} className="h-28" />
        ))}
      </div>
      <Block className="h-48" />
      <div className="grid gap-6 md:grid-cols-2">
        <Block className="h-40" />
        <Block className="h-40" />
      </div>
    </div>
  )
}
