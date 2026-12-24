import { WifiOff } from 'lucide-react'

/** A line of the top bar that stays in sight while the page scrolls: being offline. */
export function BarStrip({
  title,
  text,
  action,
  className = '',
}: {
  title: string
  text: string
  action?: { label: string; pending?: boolean; onSelect: () => void }
  className?: string
}) {
  return (
    <div role="status" className={`page-bar-strip ${className}`}>
      <WifiOff aria-hidden="true" className="size-5.5 shrink-0" />
      <p className="min-w-0 flex-1">
        <strong>{title}</strong>
        <span>{text}</span>
      </p>
      {action ? (
        <button
          type="button"
          disabled={action.pending}
          onClick={action.onSelect}
        >
          {action.label}
        </button>
      ) : null}
    </div>
  )
}
