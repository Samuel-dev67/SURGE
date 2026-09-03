import { cn } from '@/lib/utils'

export function Card({ className, children, ...props }) {
  return (
    <div
      className={cn(
        'rounded-panel border border-ink/10 bg-paper-dim/40 dark:border-paper/10 dark:bg-charcoal-raised',
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}
