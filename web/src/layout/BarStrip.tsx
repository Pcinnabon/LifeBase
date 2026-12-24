import { WifiOff, type LucideIcon } from 'lucide-react'

/** A line of the top bar that stays in sight while the page scrolls: being offline, or a
 * watchlist that is gone. */
export function BarStrip({
  icon: Icon = WifiOff,
  title,
  text,
  action,
  className = '',
}: {
  icon?: LucideIcon
  title: string
  text: string
  action?: {
    label: string
    /** Instead of the word. */
    icon?: LucideIcon
    pending?: boolean
    onSelect: () => void
  }
  className?: string
}) {
  const Glyph = action?.icon
  return (
    <div role="status" className={`page-bar-strip ${className}`}>
      <Icon aria-hidden="true" className="size-5.5 shrink-0" />
      <p className="min-w-0 flex-1">
        <strong>{title}</strong>
        <span>{text}</span>
      </p>
      {action ? (
        <button
          type="button"
          aria-label={Glyph ? action.label : undefined}
          disabled={action.pending}
          onClick={action.onSelect}
        >
          {Glyph ? <Glyph className="size-6" /> : action.label}
        </button>
      ) : null}
    </div>
  )
}
