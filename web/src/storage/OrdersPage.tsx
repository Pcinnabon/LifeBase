import type { TFunction } from 'i18next'
import { Archive } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  getListStorageOrdersQueryOptions,
  useCreateStorageOrder,
  useGetShoppingList,
  useListStorageOrders,
  useUpdateStorageOrder,
  type OrderState,
  type ShoppingLineResponse,
  type StorageOrderResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { DoneArt } from '@/illustrations/DoneArt'
import { useOnline } from '@/pwa/online'
import { ORDER_ARCHIVE } from './addresses'
import { ListRow } from './ListRow'
import { OrderSheet } from './OrderSheet'
import { hostOf, STAGES } from './orders'
import { QuickAdd } from './QuickAdd'
import { ReceivedDialog } from './ReceivedDialog'
import { SectionPage } from './SectionPage'
import { reasonText, toBuyText } from './shoppingLines'
import { usePages } from './usePages'
import { useRefreshStorage } from './useRefreshStorage'

const PAGE = 50

const useOrders = (state: OrderState) =>
  usePages(PAGE, (part) => getListStorageOrdersQueryOptions({ state, ...part }))

/** What is not bought in a shop but ordered. A thing that is always ordered gets here by
 * itself when it runs out. The button of a row names its next stage; what has come leaves
 * for the archive. */
export function OrdersPage() {
  const { t } = useTranslation('storage')
  const low = useGetShoppingList({ by_order: true })
  const wanted = useOrders('to_order')
  const coming = useOrders('ordered')
  const ready = useOrders('ready')
  const archive = useListStorageOrders({
    state: 'received',
    limit: 1,
    offset: 0,
  })
  const queries = [low, wanted.first, coming.first, ready.first]
  const failed = queries.find(({ isError, data }) => isError && !data)
  const lines = low.data?.items ?? []
  const today = low.data?.today ?? ''
  const stages = [
    { state: 'to_order', orders: wanted, lines },
    { state: 'ordered', orders: coming, lines: [] },
    { state: 'ready', orders: ready, lines: [] },
  ] as const
  const isEmpty = stages.every(
    (stage) => stage.lines.length + stage.orders.total === 0,
  )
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
          {stages.map(({ state, orders, lines: counted }) =>
            counted.length + orders.total > 0 ? (
              <Block
                key={state}
                rows
                title={t(`orders.state.${state}`)}
                actions={
                  orders.left > 0 ? (
                    <Button variant="secondary" onClick={orders.showMore}>
                      {t('home.more', { left: orders.left })}
                    </Button>
                  ) : null
                }
              >
                {counted.map((line) => (
                  <LowLine key={line.item_id} line={line} today={today} />
                ))}
                {orders.items.map((order) => (
                  <Order key={order.id} order={order} />
                ))}
              </Block>
            ) : null,
          )}
          {archive.data?.total ? (
            <Link
              to={ORDER_ARCHIVE}
              className="inline-flex min-h-10 items-center gap-1.5 justify-self-center rounded-md px-2 text-sm/5 text-muted-foreground outline-none focus-visible:outline-2 focus-visible:outline-focus"
            >
              <Archive aria-hidden="true" className="size-4 shrink-0" />
              {t('orders.archive')}
            </Link>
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

/** Moves a row on: names the next stage, and asks before it goes there. */
function NextStage({
  name,
  next,
  pending,
  error,
  onMove,
  onReceived,
}: {
  name: string
  next: Exclude<OrderState, 'to_order'>
  pending: boolean
  error: unknown
  onMove: (done: () => void) => void
  onReceived?: () => void
}) {
  const { t } = useTranslation('storage')
  const online = useOnline()
  const [asking, setAsking] = useState(false)
  const label = t(`orders.state.${next}`)
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        className="shrink-0"
        disabled={!online}
        aria-haspopup="dialog"
        aria-label={t('orders.move', { name, stage: label })}
        onClick={() => {
          if (next === 'received') onReceived?.()
          else setAsking(true)
        }}
      >
        {label}
      </Button>
      {next === 'received' ? null : (
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={t(`orders.moveTitle.${next}`, { name })}
          text={t(`orders.moveText.${next}`)}
          confirm={t(`orders.moveYes.${next}`)}
          pending={pending}
          error={error}
          onConfirm={() => onMove(() => setAsking(false))}
        />
      )}
    </>
  )
}

const amountOf = (
  about: Parameters<typeof toBuyText>[0],
  t: TFunction<'storage'>,
  language: string,
) => {
  const text = toBuyText(about, t, language)
  return text ? [text.amount, text.each].filter(Boolean).join(' ') : null
}
const joined = (...parts: (string | null)[]) =>
  parts.filter(Boolean).join(' · ')

/** A thing that is always ordered and runs out. It becomes an order once it moves on. */
function LowLine({
  line,
  today,
}: {
  line: ShoppingLineResponse
  today: string
}) {
  const { t, i18n } = useTranslation('storage')
  const refresh = useRefreshStorage()
  const [open, setOpen] = useState(false)
  const create = useCreateStorageOrder({ mutation: { onSuccess: refresh } })
  return (
    <ListRow
      name={line.name}
      detail={joined(
        amountOf(line, t, i18n.language),
        reasonText(line, today, t, i18n.language),
      )}
      photoUrl={line.photo_url}
      end={
        <NextStage
          name={line.name}
          next="ordered"
          pending={create.isPending}
          error={create.error}
          onMove={(done) =>
            create.mutate(
              {
                data: {
                  name: line.name,
                  item_id: line.item_id,
                  amount: line.amount,
                  state: 'ordered',
                },
              },
              { onSuccess: done },
            )
          }
        />
      }
      onOpen={() => setOpen(true)}
    >
      {open ? <OrderSheet line={line} onClose={() => setOpen(false)} /> : null}
    </ListRow>
  )
}

function Order({ order }: { order: StorageOrderResponse }) {
  const { t, i18n } = useTranslation('storage')
  const refresh = useRefreshStorage()
  const [open, setOpen] = useState<'form' | 'received' | null>(null)
  const update = useUpdateStorageOrder({ mutation: { onSuccess: refresh } })
  const close = () => setOpen(null)
  const next = STAGES[STAGES.indexOf(order.state) + 1]
  return (
    <ListRow
      name={order.name}
      detail={joined(
        order.item
          ? amountOf({ ...order.item, amount: order.amount }, t, i18n.language)
          : null,
        order.note,
        hostOf(order.url),
      )}
      photoUrl={order.item?.photo_url ?? null}
      end={
        next && next !== 'to_order' ? (
          <NextStage
            name={order.name}
            next={next}
            pending={update.isPending}
            error={update.error}
            onMove={(done) =>
              update.mutate(
                { orderId: order.id, data: { state: next } },
                { onSuccess: done },
              )
            }
            onReceived={() => setOpen('received')}
          />
        ) : null
      }
      onOpen={() => setOpen('form')}
    >
      {open === 'form' ? <OrderSheet order={order} onClose={close} /> : null}
      {open === 'received' ? (
        <ReceivedDialog order={order} onClose={close} />
      ) : null}
    </ListRow>
  )
}
