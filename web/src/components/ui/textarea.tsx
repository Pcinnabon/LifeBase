import * as React from 'react'
import { cn } from 'cn'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'flex field-sizing-content min-h-16 w-full rounded-md border border-transparent border-b-input bg-muted transition-[background-color,border-color,box-shadow] duration-(--duration-fast) ease-standard outline-none hover:bg-[color-mix(in_oklch,var(--tone-container)_70%,var(--muted))] focus-visible:border-b-ring focus-visible:shadow-[inset_0_-1px_var(--focus)] aria-invalid:border-b-destructive aria-invalid:shadow-[inset_0_-1px_var(--error)] px-2.5 py-2 text-base placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
