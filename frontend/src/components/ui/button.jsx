import * as React from 'react'
import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo focus-visible:ring-offset-2 focus-visible:ring-offset-paper dark:focus-visible:ring-offset-charcoal disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          'bg-ink text-paper hover:bg-ink/90 dark:bg-paper dark:text-ink dark:hover:bg-paper/90',
        highlight:
          'bg-highlighter text-ink hover:bg-highlighter/90',
        ghost:
          'bg-transparent text-ink hover:bg-ink/5 dark:text-paper dark:hover:bg-paper/10',
        outline:
          'border border-ink/15 text-ink hover:bg-ink/5 dark:border-paper/20 dark:text-paper dark:hover:bg-paper/10',
        // Sprint 8-6.5: consolidates the ad hoc red-300/red-600 utility
        // classes previously hand-rolled per delete dialog into the
        // shared `error` token, so "destructive" always means the same
        // red everywhere (dialogs, danger confirmations).
        destructive:
          'border border-error/30 text-error hover:bg-error-soft dark:border-error/40 dark:text-error dark:hover:bg-error/15',
      },
      size: {
        sm: 'h-9 px-4 text-sm',
        md: 'h-11 px-6 text-sm',
        lg: 'h-12 px-7 text-base',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
)

const Button = React.forwardRef(
  ({ className, variant, size, as: Comp = 'button', ...props }, ref) => {
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = 'Button'

export { Button, buttonVariants }
