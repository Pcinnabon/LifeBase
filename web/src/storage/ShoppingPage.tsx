import { keepPreviousData, useQueryClient } from '@tanstack/react-query'
import { ShoppingCart, SlidersHorizontal, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import {
  useAddToShoppingList,
  useListStockItems,
  useMarkShoppingRow,
  type ShoppingLineResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { SuggestField } from '@/components/SuggestField'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { errorMessage } from '@/i18n/errors'
import { DoneArt } from '@/illustrations/DoneArt'
import { cn } from '@/lib/utils'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { MENU, SHOP } from './addresses'
import { CartActions } from './CartActions'
import { ItemForm } from './ItemForm'
import { ItemSheet } from './ItemSheet'
import { NAME_MAX } from './limits'
import { SectionPage } from './SectionPage'
import {
  reasonText,
  toBuyText,
  useShelves,
  useShoppingList,
} from './shoppingLines'
import { rowKey, tick } from './ticks'
import { useRefreshStorage } from './useRefreshStorage'

/** What to buy and why, with the way to the list for the shop itself (ShopPage). It is
 * counted by the backend, so ticking and removing only marks a row. */
export function ShoppingPage() {
  const { t } = useTranslation('storage')
  const { list, items, today } = useShoppingList()
  const state = openedFrom(useLocation())
  const isEmpty = items?.length === 0
  return (
    <SectionPage tab="shopping">
      {items ? (
        <>
          <Add plain={isEmpty} />
          <List items={items} today={today} />
        </>
      ) : list.isError ? (
        <LoadFailed error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <PageLoading shape="rows" />
      )}
      {isEmpty ? (
        <Summary
          art={<DoneArt />}
          title={t('shopping.empty')}
          text={t('shopping.emptyText')}
        >
          <Button asChild variant="secondary">
            <Link to={MENU} state={state}>
              {t('shopping.openMenu')}
            </Link>
          </Button>
        </Summary>
      ) : null}
    </SectionPage>
  )
}

function Add({
  plain = false,
}: {
  /** On the colour of an empty page, not on a white block. */
  plain?: boolean
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const words = text.trim()
  const search = useListStockItems(
    { q: words, limit: 20, offset: 0 },
    {
      query: {
        enabled: online && words !== '',
        placeholderData: keepPreviousData,
      },
    },
  )
  const add = useAddToShoppingList({
    mutation: {
      onSuccess: () => {
        setText('')
        return refresh()
      },
    },
  })
  return (
    <Block className={plain ? 'bg-transparent pb-0' : undefined}>
      <form
        noValidate
        className="flex items-end gap-3"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          if (words && !add.isPending) add.mutate({ data: { text: words } })
        }}
      >
        <SuggestField
          className="flex-1"
          label={s('shopping.addLabel')}
          names={
            words ? (search.data?.items ?? []).map(({ name }) => name) : []
          }
          value={text}
          maxLength={NAME_MAX}
          enterKeyHint="done"
          onChange={setText}
        />
        <Button
          type="submit"
          aria-label={s('shopping.add')}
          disabled={!online || !words}
          pending={add.isPending}
        >
          {s('shopping.addShort')}
        </Button>
      </form>
      {online ? (
        <button
          type="button"
          className="-ml-1 inline-flex min-h-10 items-center gap-1.5 justify-self-start rounded-md px-1 text-sm/5 text-muted-foreground outline-none focus-visible:outline-2 focus-visible:outline-focus"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <SlidersHorizontal aria-hidden="true" className="size-4 shrink-0" />
          {s('shopping.full')}
        </button>
      ) : null}
      {open ? (
        <ItemForm
          toBuy
          name={words}
          onSaved={() => setText('')}
          onClose={() => setOpen(false)}
        />
      ) : null}
      {add.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, add.error)}
        </p>
      ) : null}
    </Block>
  )
}

function List({
  items,
  today,
}: {
  items: ShoppingLineResponse[]
  today: string
}) {
  const { t } = useTranslation('storage')
  const state = openedFrom(useLocation())
  const shelvesOf = useShelves(t('shopping.other'))
  const open = items.filter(({ checked }) => !checked)
  const cart = items.filter(({ checked }) => checked)
  return (
    <>
      {items.length > 0 ? (
        <div className="flex items-center justify-between gap-3 px-4 md:px-7">
          <p className="text-sm/5 text-muted-foreground">
            {open.length > 0
              ? t('shopping.left', { count: open.length })
              : t('shop.done')}
          </p>
          <Button asChild variant="secondary">
            <Link to={SHOP} state={state}>
              <ShoppingCart />
              {t('shop.title')}
            </Link>
          </Button>
        </div>
      ) : null}
      {shelvesOf(open).map(({ name, lines }) => (
        <Block key={name} rows title={name ?? undefined}>
          {lines.map((line) => (
            <Line key={rowKey(line)} line={line} today={today} />
          ))}
        </Block>
      ))}
      {cart.length > 0 ? (
        <Block rows title={t('shopping.cart')} actions={<CartActions />}>
          {cart.map((line) => (
            <Line key={rowKey(line)} line={line} today={today} />
          ))}
        </Block>
      ) : null}
    </>
  )
}

/** Only its box ticks a row off: the row itself opens all about the thing, and the cross
 * asks first. */
function Line({ line, today }: { line: ShoppingLineResponse; today: string }) {
  const { t, i18n } = useTranslation('storage')
  const online = useOnline()
  const queryClient = useQueryClient()
  const refresh = useRefreshStorage()
  const [open, setOpen] = useState<'card' | 'remove' | null>(null)
  const remove = useMarkShoppingRow({
    mutation: {
      onSuccess: () => {
        setOpen(null)
        return refresh()
      },
    },
  })
  const row = line.item_id ? { item_id: line.item_id } : { row_id: line.row_id }
  const removeRow = () => remove.mutate({ data: { ...row, state: 'removed' } })
  const buy = toBuyText(line, t, i18n.language)
  const close = () => setOpen(null)
  return (
    <div className="flex min-h-15 items-center gap-4 py-2">
      <Checkbox
        checked={line.checked}
        aria-label={t('shopping.inCart', { name: line.name })}
        onCheckedChange={(value) => tick(queryClient, line, value === true)}
      />
      <button
        type="button"
        aria-haspopup="dialog"
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left text-base/5.5 outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-focus"
        onClick={() => setOpen('card')}
      >
        {line.photo_url ? (
          <img
            src={line.photo_url}
            alt=""
            className="size-11 shrink-0 rounded-md object-cover outline-1 -outline-offset-1 outline-(--outline-variant)"
          />
        ) : null}
        <span className="min-w-0 flex-1 break-words">
          <span
            className={cn(
              'font-medium',
              line.checked && 'text-muted-foreground line-through',
            )}
          >
            {line.name}
          </span>
          <small className="mt-0.75 block text-sm/5 text-muted-foreground">
            {reasonText(line, today, t, i18n.language)}
          </small>
        </span>
        {buy ? (
          <span className="shrink-0 text-right">
            <b className="font-semibold tabular-nums">{buy.amount}</b>
            {buy.each ? (
              <small className="mt-0.75 block text-sm/5 text-muted-foreground">
                {buy.each}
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
        aria-label={t('shopping.remove', { name: line.name })}
        onClick={() => {
          remove.reset()
          setOpen('remove')
        }}
      >
        <X />
      </Button>
      {open !== 'card' ? null : line.item_id ? (
        <ItemSheet
          id={line.item_id}
          line={line}
          today={today}
          onClose={close}
        />
      ) : (
        // Only words so far: they become a thing with all that belongs to it.
        <ItemForm toBuy name={line.name} onSaved={removeRow} onClose={close} />
      )}
      <ConfirmDialog
        open={open === 'remove'}
        onOpenChange={close}
        title={t('shopping.removeTitle', { name: line.name })}
        text={t(line.item_id ? 'shopping.removeItem' : 'shopping.removeText')}
        confirm={t('shopping.removeYes')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={removeRow}
      />
    </div>
  )
}
