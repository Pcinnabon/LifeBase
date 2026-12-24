import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { TitleStatus } from '@/api/generated'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Building blocks shared by the entry sheet and the add form. */

export function Field({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </span>
      {children}
    </label>
  )
}

export function Group({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div role="group" aria-label={label} className="space-y-1.5">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      {children}
    </div>
  )
}

export function ToggleChip({
  pressed,
  className,
  onClick,
  children,
}: {
  pressed: boolean
  className: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'min-h-8 rounded-full px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        pressed
          ? className
          : 'border border-border text-foreground hover:bg-muted',
      )}
    >
      {children}
    </button>
  )
}

/** The four statuses as buttons. Short labels keep them on one row on wider screens; a
 * long label in another language wraps instead of running out of its button. */
export function StatusPicker({
  value,
  onChange,
}: {
  value: TitleStatus
  onChange: (status: TitleStatus) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
      {Object.values(TitleStatus).map((status) => (
        <Button
          key={status}
          type="button"
          variant={value === status ? 'default' : 'secondary'}
          aria-pressed={value === status}
          onClick={() => onChange(status)}
          className="h-auto min-h-9 py-1.5 leading-tight whitespace-normal"
        >
          {t(`entries.statusFilter.${status}`)}
        </Button>
      ))}
    </div>
  )
}
