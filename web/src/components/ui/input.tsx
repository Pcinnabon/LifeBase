import * as React from 'react'
import { cn } from 'cn'

/*
 * A field is a line, not a box: the text, a hairline under it and a pencil at the end
 * that leaves when the member types. The line of the focused field is drawn from the
 * left. The look is the class `field-line` in index.css, shared with the text area and
 * the list. A search is a filled box instead (`type="search"`).
 */
function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'h-11 w-full min-w-0 text-[1.0625rem]/6 text-foreground outline-none file:inline-flex file:border-0 file:bg-transparent file:text-sm file:font-semibold file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed',
        type === 'search'
          ? 'appearance-none rounded-md bg-muted px-3 focus-visible:outline-2 focus-visible:outline-focus'
          : 'field-line',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
