import { cn } from 'cn'

/**
 * A tick drawn from its start when it appears (a checkbox, a done set). It inherits
 * the text colour; with "reduce motion" it appears at once.
 */
export function TickIcon({ className }: { className?: string }) {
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
      className={cn('size-4', className)}
    >
      <path
        d="M5 12.5l4.5 4.5L19 7.5"
        pathLength={1}
        strokeDasharray={1}
        className="animate-[tick-draw_var(--duration-base)_var(--motion-ease-out)_both]"
      />
    </svg>
  )
}
