import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from 'cn'
import { Slot } from 'radix-ui'

/*
 * The buttons of the design system (design/mockups/frames/ds-components.css). Pressing
 * one squeezes it a little from above and below. A button that cannot be used yet turns
 * grey; one whose request is on its way (`pending`) takes the soft tone instead, so it
 * does not look broken.
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-semibold whitespace-nowrap transition-[color,background-color,scale,filter] duration-(--duration-press) ease-standard outline-none select-none hover:brightness-[0.96] active:not-aria-[haspopup]:scale-y-[0.95833] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus disabled:pointer-events-none aria-disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5.5",
  {
    variants: {
      variant: {
        // The screen's main action, in the tone: the brand, or the section's colour.
        default:
          'bg-tone text-on-tone disabled:bg-surface-variant disabled:text-muted-foreground disabled:aria-busy:bg-tone-container disabled:aria-busy:text-on-tone-container',
        // Every other button with a fill: the soft tone.
        secondary:
          'bg-tone-container text-on-tone-container disabled:not-aria-busy:bg-surface-variant disabled:not-aria-busy:text-muted-foreground',
        // Text only: the quiet way out of a dialog, and buttons with an icon.
        ghost: 'disabled:not-aria-busy:opacity-35',
        // Text only, for an action that throws something away.
        destructive: 'text-destructive disabled:not-aria-busy:opacity-35',
        // A link inside a text.
        link: 'text-on-tone-container underline-offset-4 hover:underline disabled:opacity-35',
      },
      size: {
        default: 'h-12 px-4 text-base',
        // For the top bar and for a second action inside a row.
        sm: 'h-11 px-3 text-[0.9375rem]',
        icon: 'size-12',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  pending = false,
  disabled,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /** Its request is on its way: the button waits and cannot be pressed again. */
    pending?: boolean
  }) {
  const Comp = asChild ? Slot.Root : 'button'

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      aria-busy={pending || undefined}
      disabled={pending || disabled}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
