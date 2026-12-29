import { useQueryClient } from '@tanstack/react-query'
import { ShoppingCart, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import {
  useAddToShoppingList,
  type ShoppingLineResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { sameName } from '@/components/names'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DoneArt } from '@/illustrations/DoneArt'
import { openedFrom } from '@/layout/goBack'
import { MENU, SHOP } from './addresses'
import { CartActions } from './CartActions'
import { CartSheet } from './CartSheet'
import { useOnline } from '@/pwa/online'
import { ItemForm } from './ItemForm'
import { ItemSheet } from './ItemSheet'
import { ListRow } from './ListRow'
import { QuickAdd } from './QuickAdd'
import { RemoveLine } from './RemoveLine'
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
          <Add items={items} plain={isEmpty} />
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

/** It is in the list at once; its form opens over it, to be filled in or swiped away. */
function Add({
  items,
  plain = false,
}: {
  items: ShoppingLineResponse[]
  /** On the colour of an empty page, not on a white block. */
  plain?: boolean
}) {
  const { t } = useTranslation('storage')
  const refresh = useRefreshStorage()
  /** The row that has just been added, or nothing yet: then the form starts empty. */
  const [form, setForm] = useState<ShoppingLineResponse | 'empty' | null>(null)
  const add = useAddToShoppingList({ mutation: { onSuccess: refresh } })
  return (
    <QuickAdd
      label={t('shopping.addLabel')}
      submitLabel={t('shopping.add')}
      plain={plain}
      pending={add.isPending}
      error={add.error}
      onAdd={(words, done) => {
        if (!words) {
          setForm('empty')
          return
        }
        const before = new Set(items.map(({ row_id }) => row_id))
        add.mutate(
          { data: { text: words } },
          {
            onSuccess: (list) => {
              const added = list.items.filter(
                ({ item_id, row_id }) => item_id ?? !before.has(row_id),
              )
              done()
              setForm(sameName(added, words) ?? null)
            },
          },
        )
      }}
    >
      {form ? (
        <ItemForm
          toBuy
          line={form === 'empty' ? undefined : form}
          onClose={() => setForm(null)}
        />
      ) : null}
    </QuickAdd>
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
  const [isPuttingAway, putAway] = useState(false)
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
        <Block
          rows
          title={t('shopping.cart')}
          actions={<CartActions onPutAway={() => putAway(true)} />}
        >
          {cart.map((line) => (
            <Line key={rowKey(line)} line={line} today={today} />
          ))}
        </Block>
      ) : null}
      {isPuttingAway ? (
        <CartSheet lines={cart} today={today} onClose={() => putAway(false)} />
      ) : null}
    </>
  )
}

function Line({ line, today }: { line: ShoppingLineResponse; today: string }) {
  const { t, i18n } = useTranslation('storage')
  const queryClient = useQueryClient()
  const online = useOnline()
  const [open, setOpen] = useState<'card' | 'remove' | null>(null)
  const close = () => setOpen(null)
  return (
    <ListRow
      name={line.name}
      detail={reasonText(line, today, t, i18n.language)}
      photoUrl={line.photo_url}
      amount={toBuyText(line, t, i18n.language)}
      done={line.checked}
      start={
        <Checkbox
          checked={line.checked}
          aria-label={t('shopping.inCart', { name: line.name })}
          onCheckedChange={(checked) =>
            tick(queryClient, line, checked === true)
          }
        />
      }
      end={
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2 shrink-0"
          disabled={!online}
          aria-haspopup="dialog"
          aria-label={t('shopping.remove', { name: line.name })}
          onClick={() => setOpen('remove')}
        >
          <X />
        </Button>
      }
      onOpen={() => setOpen('card')}
    >
      {open !== 'card' ? null : line.item_id ? (
        <ItemSheet
          id={line.item_id}
          line={line}
          today={today}
          onClose={close}
        />
      ) : (
        // Only words so far: they become a thing with all that belongs to it.
        <ItemForm toBuy line={line} onClose={close} />
      )}
      {open === 'remove' ? <RemoveLine line={line} onClose={close} /> : null}
    </ListRow>
  )
}
