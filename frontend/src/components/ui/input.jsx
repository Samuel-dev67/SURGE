import * as React from 'react'
import { cn } from '@/lib/utils'

const Input = React.forwardRef(({ className, type = 'text', ...props }, ref) => (
  <input
    type={type}
    ref={ref}
    className={cn(
      'flex h-11 w-full rounded-lg border border-ink/15 bg-paper px-3.5 text-sm text-ink placeholder:text-ink-soft/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo disabled:cursor-not-allowed disabled:opacity-50 dark:border-paper/20 dark:bg-charcoal-raised dark:text-paper dark:placeholder:text-fog/50',
      className
    )}
    {...props}
  />
))
Input.displayName = 'Input'

export { Input }
