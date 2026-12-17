import { cn } from 'cn'

/**
 * A tick drawn from its start when `drawn` turns on and taken back when it turns off
 * (a checkbox, a done set); inside a checkbox it follows the checkbox. It inherits the
 * text colour; with "reduce motion" it changes at once. Styles: index.css.
 */
export function TickIcon({
  className,
  drawn = true,
}: {
  className?: string
  drawn?: boolean
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-slot="tick"
      data-drawn={drawn}
      className={cn('size-4', className)}
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
    </svg>
  )
}
