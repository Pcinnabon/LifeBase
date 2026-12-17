import * as React from 'react'
import { cn } from 'cn'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'h-8 w-full min-w-0 rounded-md border border-transparent border-b-input bg-muted transition-[background-color,border-color,box-shadow] duration-(--duration-fast) ease-standard outline-none hover:bg-[color-mix(in_oklch,var(--tone-container)_70%,var(--muted))] focus-visible:border-b-ring focus-visible:shadow-[inset_0_-1px_var(--focus)] aria-invalid:border-b-destructive aria-invalid:shadow-[inset_0_-1px_var(--error)] px-2.5 py-1 text-base file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
