import type { TFunction } from 'i18next'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getListStorageOrdersQueryOptions,
  useCreateStorageOrder,
  useDeleteStorageOrder,
  useGetShoppingList,
  useReceiveStorageOrder,
  useUpdateStorageOrder,
  type OrderState,
  type ShoppingLineResponse,
  type StorageOrderResponse,
} from '@/api/generated'
import { Block, RowButton } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { DoneArt } from '@/illustrations/DoneArt'
import { useOnline } from '@/pwa/online'
import { pastDayText } from '@/workouts/format'
import { FoldedBlock } from './FoldedBlock'
import { ItemForm } from './ItemForm'
import { ItemSheet } from './ItemSheet'
import { ListRow } from './ListRow'
import { OrderSheet } from './OrderSheet'
import { hostOf } from './orders'
import { QuickAdd } from './QuickAdd'
import { RemoveLine } from './RemoveLine'
import { SectionPage } from './SectionPage'
import { reasonText, toBuyText } from './shoppingLines'
import { usePages } from './usePages'
import { useRefreshStorage } from './useRefreshStorage'

const PAGE = 50

const useOrders = (state: OrderState) =>
  usePages(PAGE, (part) => getListStorageOrdersQueryOptions({ state, ...part }))

/** What is not bought in a shop but ordered: the same list as To buy, with a way of its
 * own. A thing that is always ordered gets here by itself when it runs out; a tick moves a
 * row on, first to "on the way", then into the storage. */
export function OrdersPage() {
  const { t } = useTranslation('storage')
  const low = useGetShoppingList({ by_order: true })
  const wanted = useOrders('to_order')
  const coming = useOrders('ordered')
  const received = useOrders('received')
  const queries = [low, wanted.first, coming.first, received.first]
  const failed = queries.find(({ isError, data }) => isError && !data)
  const lines = low.data?.items ?? []
  const today = low.data?.today ?? ''
  const isEmpty =
    lines.length + wanted.total + coming.total + received.total === 0
  const rows = (orders: StorageOrderResponse[]) =>
    orders.map((order) => <Order key={order.id} order={order} today={today} />)
  const more = ({ left, showMore }: typeof wanted) =>
    left > 0 ? (
      <Button variant="secondary" onClick={showMore}>
        {t('home.more', { left })}
      </Button>
    ) : null
  return (
    <SectionPage tab="orders">
      {failed ? (
        <LoadFailed
          error={failed.error}
          onRetry={() => void failed.refetch()}
        />
      ) : queries.some(({ data }) => !data) ? (
        <PageLoading shape="rows" />
      ) : (
        <>
          <Add plain={isEmpty} />
          {isEmpty ? (
            <Summary
              art={<DoneArt />}
              title={t('orders.empty')}
              text={t('orders.emptyText')}
            />
          ) : null}
          {lines.length + wanted.total > 0 ? (
            <Block
              rows
              title={t('orders.state.to_order')}
              actions={more(wanted)}
            >
              {lines.map((line) => (
                <LowLine key={line.item_id} line={line} today={today} />
              ))}
              {rows(wanted.items)}
            </Block>
          ) : null}
          {coming.total > 0 ? (
            <Block
              rows
              title={t('orders.state.ordered')}
              actions={more(coming)}
            >
              {rows(coming.items)}
            </Block>
          ) : null}
          {received.total > 0 ? (
            <FoldedBlock
              title={t('orders.state.received')}
              count={received.total}
            >
              {rows(received.items)}
              {received.left > 0 ? (
                <div className="grid py-3">{more(received)}</div>
              ) : null}
            </FoldedBlock>
          ) : null}
        </>
      )}
    </SectionPage>
  )
}

function Add({ plain }: { plain: boolean }) {
  const { t } = useTranslation('storage')
  const refresh = useRefreshStorage()
  const [form, setForm] = useState<StorageOrderResponse | 'empty' | null>(null)
  const create = useCreateStorageOrder({ mutation: { onSuccess: refresh } })
  return (
    <QuickAdd
      label={t('orders.name')}
      submitLabel={t('orders.add')}
      plain={plain}
      pending={create.isPending}
      error={create.error}
      onAdd={(words, done) => {
        if (!words) {
          setForm('empty')
          return
        }
        create.mutate(
          { data: { name: words } },
          {
            onSuccess: (order) => {
              done()
              setForm(order)
            },
          },
        )
      }}
    >
      {form ? (
        <OrderSheet
          order={form === 'empty' ? undefined : form}
          added={form !== 'empty'}
          onClose={() => setForm(null)}
        />
      ) : null}
    </QuickAdd>
  )
}

/** A thing that is always ordered and runs out. The tick makes an order of it. */
function LowLine({
  line,
  today,
}: {
  line: ShoppingLineResponse
  today: string
}) {
  const { t, i18n } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const [open, setOpen] = useState<'card' | 'remove' | null>(null)
  const create = useCreateStorageOrder({ mutation: { onSuccess: refresh } })
  const close = () => setOpen(null)
  return (
    <ListRow
      name={line.name}
      detail={reasonText(line, today, t, i18n.language)}
      photoUrl={line.photo_url}
      amount={toBuyText(line, t, i18n.language)}
      checked={create.isPending}
      tickLabel={t('orders.tickOrdered', { name: line.name })}
      tickDisabled={!online || create.isPending}
      onTick={() =>
        create.mutate({
          data: {
            name: line.name,
            item_id: line.item_id,
            amount: line.amount,
            state: 'ordered',
          },
        })
      }
      onOpen={() => setOpen('card')}
      removeLabel={t('shopping.remove', { name: line.name })}
      onRemove={() => setOpen('remove')}
    >
      {open === 'card' && line.item_id ? (
        <ItemSheet
          id={line.item_id}
          line={line}
          today={today}
          onClose={close}
        />
      ) : null}
      {open === 'remove' ? <RemoveLine line={line} onClose={close} /> : null}
    </ListRow>
  )
}

/** "Expected January 3 · For the jug · shop.example". */
function detailOf(
  { state, note, url, due_on: due, received_on: came }: StorageOrderResponse,
  today: string,
  t: TFunction<'storage'>,
  language: string,
): string {
  const day = (date: string) => pastDayText(date, today, language)
  return [
    state === 'received' && came
      ? t('orders.came', { day: day(came) })
      : due
        ? t(due < today ? 'orders.late' : 'orders.due', { day: day(due) })
        : null,
    note,
    hostOf(url),
  ]
    .filter(Boolean)
    .join(' · ')
}

function Order({
  order,
  today,
}: {
  order: StorageOrderResponse
  today: string
}) {
  const { t, i18n } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const [open, setOpen] = useState<'form' | 'remove' | 'received' | null>(null)
  const update = useUpdateStorageOrder({ mutation: { onSuccess: refresh } })
  const { state, name } = order
  const detail = detailOf(order, today, t, i18n.language)
  const close = () => setOpen(null)
  if (state === 'received') {
    return (
      <>
        <RowButton
          title={name}
          detail={detail}
          end={null}
          aria-haspopup="dialog"
          onClick={() => setOpen('form')}
        />
        {open ? <OrderSheet order={order} onClose={close} /> : null}
      </>
    )
  }
  return (
    <ListRow
      name={name}
      detail={detail}
      photoUrl={order.item?.photo_url ?? null}
      amount={
        order.item
          ? toBuyText({ ...order.item, amount: order.amount }, t, i18n.language)
          : null
      }
      checked={update.isPending || open === 'received'}
      tickLabel={t(
        state === 'to_order' ? 'orders.tickOrdered' : 'orders.tickReceived',
        { name },
      )}
      tickDisabled={!online || update.isPending}
      onTick={() => {
        if (state === 'ordered') setOpen('received')
        else update.mutate({ orderId: order.id, data: { state: 'ordered' } })
      }}
      onOpen={() => setOpen('form')}
      removeLabel={t('orders.remove', { name })}
      onRemove={() => setOpen('remove')}
    >
      {open === 'form' ? <OrderSheet order={order} onClose={close} /> : null}
      {open === 'received' ? <Received order={order} onClose={close} /> : null}
      {open === 'remove' ? <RemoveOrder order={order} onClose={close} /> : null}
    </ListRow>
  )
}

function RemoveOrder({
  order,
  onClose,
}: {
  order: StorageOrderResponse
  onClose: () => void
}) {
  const { t } = useTranslation('storage')
  const refresh = useRefreshStorage()
  const remove = useDeleteStorageOrder({
    mutation: {
      onSuccess: () => {
        onClose()
        return refresh()
      },
    },
  })
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={t('orders.deleteTitle', { name: order.name })}
      text={t('orders.deleteText')}
      confirm={t('item.delete')}
      pending={remove.isPending}
      error={remove.error}
      onConfirm={() => remove.mutate({ orderId: order.id })}
    />
  )
}

/** It has come. What is about an item fills it up; anything else becomes a thing of the
 * storage, or is only an order that is done. */
function Received({
  order,
  onClose,
}: {
  order: StorageOrderResponse
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const refresh = useRefreshStorage()
  const [toStock, setToStock] = useState(order.item !== null)
  const receive = useReceiveStorageOrder({
    mutation: {
      onSuccess: () => {
        onClose()
        return refresh()
      },
    },
  })
  if (toStock) return <ItemForm order={order} onClose={onClose} />
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogTitle>{s('orders.takeIn', { name: order.name })}</DialogTitle>
        <DialogDescription>{s('orders.takeInText')}</DialogDescription>
        {receive.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, receive.error)}
          </p>
        ) : null}
        <DialogFooter>
          <Button disabled={receive.isPending} onClick={() => setToStock(true)}>
            {s('orders.toStock')}
          </Button>
          <Button
            variant="secondary"
            pending={receive.isPending}
            onClick={() => receive.mutate({ orderId: order.id, data: {} })}
          >
            {s('orders.onlyClose')}
          </Button>
          <DialogClose asChild>
            <Button variant="ghost">{t('common.cancel')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
