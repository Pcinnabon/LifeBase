import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { useOnline } from '@/pwa/online'
import type { ToBuy } from './shoppingLines'

/** A row of what to buy or to order. Only its box ticks it off: the row itself opens all
 * about the thing, and the cross asks first (in a window given as `children`). */
export function ListRow({
  name,
  detail,
  photoUrl,
  amount,
  checked,
  tickLabel,
  tickDisabled,
  onTick,
  onOpen,
  removeLabel,
  onRemove,
  children,
}: {
  name: string
  detail: ReactNode
  photoUrl: string | null
  amount: ToBuy | null
  checked: boolean
  tickLabel: string
  tickDisabled?: boolean
  onTick: (checked: boolean) => void
  onOpen: () => void
  removeLabel: string
  onRemove: () => void
  children?: ReactNode
}) {
  const online = useOnline()
  return (
    <div className="flex min-h-15 items-center gap-4 py-2">
      <Checkbox
        checked={checked}
        disabled={tickDisabled}
        aria-label={tickLabel}
        onCheckedChange={(value) => onTick(value === true)}
      />
      <button
        type="button"
        aria-haspopup="dialog"
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left text-base/5.5 outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-focus"
        onClick={onOpen}
      >
        {photoUrl ? (
          <img
            src={photoUrl}
            alt=""
            className="size-11 shrink-0 rounded-md object-cover outline-1 -outline-offset-1 outline-(--outline-variant)"
          />
        ) : null}
        <span className="min-w-0 flex-1 break-words">
          <span
            className={cn(
              'font-medium',
              checked && 'text-muted-foreground line-through',
            )}
          >
            {name}
          </span>
          {detail ? (
            <small className="mt-0.75 block text-sm/5 text-muted-foreground">
              {detail}
            </small>
          ) : null}
        </span>
        {amount ? (
          <span className="shrink-0 text-right">
            <b className="font-semibold tabular-nums">{amount.amount}</b>
            {amount.each ? (
              <small className="mt-0.75 block text-sm/5 text-muted-foreground">
                {amount.each}
              </small>
            ) : null}
          </span>
        ) : null}
      </button>
      <Button
        variant="ghost"
        size="icon"
        className="-mr-2 shrink-0"
        disabled={!online}
        aria-haspopup="dialog"
        aria-label={removeLabel}
        onClick={onRemove}
      >
        <X />
      </Button>
      {children}
    </div>
  )
}
