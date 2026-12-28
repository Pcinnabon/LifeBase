import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { ShoppingLineResponse } from '@/api/generated'
import { useQueryClient } from '@tanstack/react-query'
import { Block } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { DoneArt } from '@/illustrations/DoneArt'
import { useLeaveTo } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { cn } from '@/lib/utils'
import { useHoldAppUpdate } from '@/pwa/hold'
import { useWakeLock } from '@/pwa/wakeLock'
import { SHOPPING } from './addresses'
import { CartActions } from './CartActions'
import { toBuyText, useShelves, useShoppingList } from './shoppingLines'
import { rowKey, tick } from './ticks'

/**
 * The list for the shop itself: large rows shelf by shelf and nothing else. The screen
 * stays on, ticks work without a network. A ticked row stays in its place, so that
 * nothing moves under the finger; a shelf with everything taken goes down to the cart.
 */
export function ShopPage() {
  const { t } = useTranslation('storage')
  const { list, items } = useShoppingList()
  const shelvesOf = useShelves(t('shopping.other'))
  const leave = useLeaveTo()
  useWakeLock(true)
  useHoldAppUpdate(true)
  // The server puts what is ticked last; here every row keeps its place.
  const lines = [...(items ?? [])].sort((a, b) => a.name.localeCompare(b.name))
  const taken = lines.filter(({ checked }) => checked)
  const isDone = lines.length > 0 && taken.length === lines.length
  const shelves = shelvesOf(lines).filter((shelf) =>
    shelf.lines.some(({ checked }) => !checked),
  )
  const onShelves = new Set(
    shelves.flatMap((shelf) => shelf.lines.map((line) => rowKey(line))),
  )
  const cart = taken.filter((line) => !onShelves.has(rowKey(line)))
  return (
    <Page
      title={t('shop.title')}
      section="storage"
      close={SHOPPING}
      closeLabel={t('shop.close')}
      offline={t('shop.offline')}
      strip={
        lines.length > 0 ? (
          <Progress done={taken.length} total={lines.length} />
        ) : null
      }
    >
      {!items ? (
        list.isError ? (
          <LoadFailed error={list.error} onRetry={() => void list.refetch()} />
        ) : (
          <PageLoading shape="rows" />
        )
      ) : lines.length === 0 ? (
        <Summary art={<DoneArt />} title={t('shopping.empty')}>
          <Button asChild variant="secondary">
            <Link to={SHOPPING} replace>
              {t('shop.close')}
            </Link>
          </Button>
        </Summary>
      ) : isDone ? (
        <Summary art={<DoneArt />} title={t('shop.done')}>
          <CartActions onFinished={() => leave(SHOPPING)} />
        </Summary>
      ) : null}
      {shelves.map(({ name, lines: rows }) => (
        <Block key={name} rows title={name ?? undefined}>
          {rows.map((line) => (
            <Line key={rowKey(line)} line={line} />
          ))}
        </Block>
      ))}
      {cart.length > 0 ? <Cart lines={cart} /> : null}
    </Page>
  )
}

/** In the bar, so it stays in sight while the list scrolls. */
function Progress({ done, total }: { done: number; total: number }) {
  const { t } = useTranslation('storage')
  return (
    <div className="mx-auto flex w-full max-w-155 items-center gap-4 px-5 pb-3.5">
      <b className="font-heading text-xl/6 font-bold tabular-nums">
        {done} / {total}
      </b>
      <div
        role="progressbar"
        aria-label={t('shop.progress')}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        className="h-2 flex-1 overflow-hidden rounded-full bg-(--bar-ink)/25"
      >
        <i
          className="block h-full rounded-full bg-(--bar-ink) transition-[width] duration-(--duration-base) ease-standard"
          style={{ width: `${(done / total) * 100}%` }}
        />
      </div>
    </div>
  )
}

/** Whole shelves that are taken, folded away. */
function Cart({ lines }: { lines: ShoppingLineResponse[] }) {
  const { t } = useTranslation('storage')
  const [open, setOpen] = useState(false)
  return (
    <Block rows>
      <button
        type="button"
        aria-expanded={open}
        className="flex min-h-14 w-full items-center gap-3 text-left font-medium text-muted-foreground outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-focus"
        onClick={() => setOpen(!open)}
      >
        <span className="flex-1">{t('shopping.cart')}</span>
        <span className="tabular-nums">{lines.length}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-5 shrink-0 transition-[rotate] duration-(--duration-fast)',
            open && 'rotate-180',
          )}
        />
      </button>
      {open
        ? lines.map((line) => <Line key={rowKey(line)} line={line} />)
        : null}
    </Block>
  )
}

function Line({ line }: { line: ShoppingLineResponse }) {
  const { t, i18n } = useTranslation('storage')
  const queryClient = useQueryClient()
  const [looking, look] = useState(false)
  const buy = toBuyText(line, t, i18n.language)
  const amount = buy ? [buy.amount, buy.each].filter(Boolean).join(' ') : null
  return (
    <div className="flex min-h-18 items-center gap-5 py-2">
      <Checkbox
        checked={line.checked}
        // As tall as the row and up to the edge of the screen.
        className="size-8 after:-inset-x-4 after:-inset-y-5"
        aria-label={t('shopping.inCart', { name: line.name })}
        onCheckedChange={(value) => tick(queryClient, line, value === true)}
      />
      <span
        className={cn(
          'min-w-0 flex-1 text-lg/6 font-medium break-words',
          line.checked && 'text-muted-foreground line-through',
        )}
      >
        {line.name}
        {amount ? (
          <span className="block text-base/6 font-normal text-muted-foreground tabular-nums">
            {amount}
          </span>
        ) : null}
      </span>
      {line.photo_url ? (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={t('photo.open', { name: line.name })}
          className={cn(
            'size-15 shrink-0 rounded-md outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
            line.checked && 'opacity-50',
          )}
          onClick={() => look(true)}
        >
          <img
            src={line.photo_url}
            alt=""
            className="size-full rounded-md object-cover outline-1 -outline-offset-1 outline-(--outline-variant)"
          />
        </button>
      ) : null}
      {looking && line.photo_url ? (
        <Dialog open onOpenChange={look}>
          <DialogContent sheet showCloseButton aria-describedby={undefined}>
            <DialogTitle className="pr-10">{line.name}</DialogTitle>
            {amount ? <p className="font-medium">{amount}</p> : null}
            <img
              src={line.photo_url}
              alt={t('photo.alt', { name: line.name })}
              className="max-h-[65dvh] w-full rounded-lg object-contain"
            />
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  )
}
