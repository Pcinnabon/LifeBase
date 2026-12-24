import * as React from 'react'
import { cn } from 'cn'
import { Label as LabelPrimitive } from 'radix-ui'

/** The name of a field: small text above its value. A label beside a checkbox or a
 * switch is ordinary text (`className="text-base"`). */
function Label({
  className,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        'flex items-center gap-2 text-[0.8125rem]/4.5 font-medium text-muted-foreground select-none group-data-[disabled=true]:pointer-events-none',
        className,
      )}
      {...props}
    />
  )
}

export { Label }
