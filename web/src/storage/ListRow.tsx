import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import type { ToBuy } from './shoppingLines'

/** A row of what to buy or to order. The row itself only opens all about the thing; what
 * happens to it is up to the controls at its ends. */
export function ListRow({
  name,
  detail,
  photoUrl,
  amount,
  done = false,
  start,
  end,
  onOpen,
  children,
}: {
  name: string
  detail: ReactNode
  photoUrl: string | null
  amount?: ToBuy | null
  done?: boolean
  start?: ReactNode
  end: ReactNode
  onOpen: () => void
  /** The windows it opens. */
  children?: ReactNode
}) {
  return (
    <div className="flex min-h-15 items-center gap-4 py-2">
      {start}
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
              done && 'text-muted-foreground line-through',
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
      {end}
      {children}
    </div>
  )
}
