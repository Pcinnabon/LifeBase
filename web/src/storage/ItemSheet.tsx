import { Barcode, Settings2, Trash2, Undo2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import {
  useAddToShoppingList,
  useChangeStockItem,
  useCreateStorageOrder,
  useDeleteStockMovement,
  useGetShoppingList,
  useGetStockItem,
  useUnlinkStockBarcode,
  type ShoppingLineResponse,
  type StockChangeKind,
  type StockItemDetails,
  type StockMovementResponse,
  type StockUnit,
} from '@/api/generated'
import { Row, RowButton, RowLink } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { Skeleton } from '@/components/Skeleton'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { pastDayText } from '@/workouts/format'
import { SCAN } from './addresses'
import { amountText, leftText, packagesText, packOf } from './amounts'
import { BuySheet } from './BuySheet'
import { useCategories } from './categories'
import { goneText } from './gone'
import { habitText } from './habit'
import { ItemForm, Levels } from './ItemForm'
import { ItemPhoto } from './ItemPhoto'
import { PackageFields } from './PackageFields'
import { Question } from './Question'
import { ShopLink } from './ShopLink'
import { reasonText, toBuyText } from './shoppingLines'
import { useAmountInput } from './useAmountInput'
import { usePackageInput } from './usePackageInput'
import { useRefreshStorage } from './useRefreshStorage'

/** The card of an item: what it looks like, how much there is, what has changed, and its
 * history. From the shopping list it also says how much to buy and why. */
export function ItemSheet({
  id,
  today,
  line,
  onClose,
}: {
  id: string
  today: string
  /** Its row in the shopping list, when it was opened there. */
  line?: ShoppingLineResponse
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState<'item' | 'buy' | null>(null)
  const details = useGetStockItem(id)
  if (details.data && editing === 'item') {
    return <ItemForm item={details.data} onClose={onClose} />
  }
  if (details.data?.unit && editing === 'buy') {
    return (
      <BuySheet
        item={details.data}
        unit={details.data.unit}
        onClose={() => setEditing(null)}
      />
    )
  }
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent sheet showCloseButton aria-describedby={undefined}>
        {details.data ? (
          <Card
            item={details.data}
            today={today}
            line={line}
            onEdit={() => setEditing('item')}
            onBuy={() => setEditing('buy')}
          />
        ) : (
          <>
            <DialogTitle className="sr-only">{t('common.loading')}</DialogTitle>
            {details.isError ? (
              <p role="alert" className="pr-10 text-destructive">
                {errorMessage(t, details.error)}
              </p>
            ) : (
              <Skeleton shape="rows" count={3} />
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Card({
  item,
  today,
  line: given,
  onEdit,
  onBuy,
}: {
  item: StockItemDetails
  today: string
  line?: ShoppingLineResponse
  onEdit: () => void
  onBuy: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('storage')
  const { language } = i18n
  const online = useOnline()
  const refresh = useRefreshStorage()
  const change = useChangeStockItem({
    mutation: {
      onSuccess: (changed) => {
        // It leaves the page behind the card, so say where it is now.
        if (item.at_home && !changed.at_home) {
          showToast({
            text: goneText(changed, s),
            section: 'storage',
          })
        }
        return refresh()
      },
    },
  })
  const list = useAddToShoppingList({
    mutation: {
      onSuccess: () => {
        showToast({ text: s('sheet.inList'), section: 'storage' })
        return refresh()
      },
    },
  })
  const toOrders = useCreateStorageOrder({
    mutation: {
      onSuccess: () => {
        showToast({ text: s('orders.inList'), section: 'storage' })
        return refresh()
      },
    },
  })
  // Opened anywhere else, it says as well that it is on the list already.
  const lines = useGetShoppingList(
    item.by_order ? { by_order: true } : undefined,
  )
  const line =
    given ?? lines.data?.items.find(({ item_id: id }) => id === item.id)
  const { unit, lots, days_left: days } = item
  const category = useCategories().of(item.category_id)
  const buy = line ? toBuyText(line, s, language) : null
  const day = (date: string) => pastDayText(date, today, language)
  const facts = [
    item.order ? s(`orders.state.${item.order.state}`) : null,
    packagesText(item, s, language),
    item.at_home && days
      ? s('sheet.lasts', { count: days })
      : // The question says more.
        item.at_home && days === 0 && !item.doubtful
        ? s('sheet.lastsOut')
        : null,
    item.doubtful ? null : habitText(item, today, s, language),
    ...lots.map(({ expires_on, amount }) =>
      unit && amount && lots.length > 1
        ? s('sheet.untilAmount', {
            amount: amountText(amount, unit, s, language),
            day: day(expires_on),
          })
        : s(expires_on < today ? 'sheet.untilPast' : 'sheet.until', {
            day: day(expires_on),
          }),
    ),
  ].filter((fact) => fact !== null)
  const error = change.error ?? list.error ?? toOrders.error
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex items-start gap-2">
        <div className="grid min-w-0 flex-1 gap-1">
          <DialogTitle>{item.name}</DialogTitle>
          {category ? (
            <p className="text-sm/5 text-muted-foreground">{category.name}</p>
          ) : null}
          <p className="font-heading text-[1.625rem]/8 font-bold">
            {leftText(item, s, language)}
          </p>
          {facts.map((fact) => (
            <p key={fact} className="text-sm/5 text-muted-foreground">
              {fact}
            </p>
          ))}
        </div>
        {/* Next to the cross of a window; on a phone there is none. */}
        <Button
          variant="ghost"
          size="icon"
          className="-mt-2 -mr-3 text-muted-foreground md:-mt-3 md:mr-8"
          disabled={!online}
          aria-label={s('item.edit')}
          onClick={onEdit}
        >
          <Settings2 />
        </Button>
      </div>
      {item.doubtful ? (
        <Question item={item} today={today} named={false} />
      ) : null}
      <ItemPhoto item={item} />
      {item.by_order && item.order_url ? (
        <ShopLink url={item.order_url} />
      ) : null}
      {line ? (
        <Row
          className="rounded-md bg-muted px-4"
          title={s(item.by_order ? 'sheet.toOrder' : 'sheet.toBuy')}
          detail={reasonText(line, today, s, language)}
          value={
            buy ? (
              <b className="text-base font-semibold text-foreground">
                {[buy.amount, buy.each].filter(Boolean).join(' ')}
              </b>
            ) : undefined
          }
        />
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
      {unit === null ? (
        <Levels
          value={item.level ?? undefined}
          disabled={!online || change.isPending}
          onChange={(level) =>
            change.mutate({
              itemId: item.id,
              data: { kind: level === 'enough' ? 'add' : 'set', level },
            })
          }
        />
      ) : (
        <Change
          // Another change starts from an empty form.
          key={item.history[0]?.id}
          item={item}
          unit={unit}
          pending={change.isPending}
          onChange={(data) => change.mutate({ itemId: item.id, data })}
        />
      )}
      {unit ? <Enough item={item} unit={unit} onOpen={onBuy} /> : null}
      {line || (item.by_order && item.order) ? null : (
        <DialogFooter>
          <Button
            variant="secondary"
            disabled={!online}
            pending={list.isPending || toOrders.isPending}
            onClick={() => {
              if (item.by_order)
                toOrders.mutate({
                  data: { name: item.name, item_id: item.id },
                })
              else list.mutate({ data: { item_id: item.id } })
            }}
          >
            {s(item.by_order ? 'sheet.toOrders' : 'sheet.toList')}
          </Button>
        </DialogFooter>
      )}
      <History item={item} day={day} />
      <Barcodes item={item} />
      {item.names.length > 0 ? (
        <p className="text-sm/5 break-words text-muted-foreground">
          {s('sheet.names', { names: item.names.join(', ') })}
        </p>
      ) : null}
    </div>
  )
}

/** How much is enough, and when the item goes to the shopping list. */
function Enough({
  item,
  unit,
  onOpen,
}: {
  item: StockItemDetails
  unit: StockUnit
  onOpen: () => void
}) {
  const { t, i18n } = useTranslation('storage')
  const online = useOnline()
  const { enough, buy_at: at } = item
  // Twelve cartons, and once the size of one.
  const pack = packOf(item, enough, at)
  const text = (amount: number) =>
    pack
      ? t('unit.pcs', { count: amount / pack })
      : amountText(amount, unit, t, i18n.language)
  const when =
    at === null
      ? t(item.by_order ? 'buy.orderOff' : 'buy.off')
      : at === 0
        ? t(item.by_order ? 'buy.orderAtNothing' : 'buy.atNothing')
        : t(item.by_order ? 'buy.orderAt' : 'buy.at', { amount: text(at) })
  return (
    <RowButton
      title={t('buy.enough')}
      detail={
        pack && (enough || at)
          ? `${t('buy.each', { size: amountText(pack, unit, t, i18n.language) })} ${when}`
          : when
      }
      value={
        <b className="text-base font-semibold text-foreground">
          {enough ? text(enough) : t('buy.set')}
        </b>
      }
      disabled={!online}
      aria-haspopup="dialog"
      onClick={onOpen}
    />
  )
}

const KINDS = ['add', 'take', 'set'] as const

function Change({
  item,
  unit,
  pending,
  onChange,
}: {
  item: StockItemDetails
  unit: StockUnit
  pending: boolean
  onChange: (data: {
    kind: StockChangeKind
    amount: number
    pack?: number | null
    expires_on?: string | null
  }) => void
}) {
  const { t } = useTranslation('storage')
  const online = useOnline()
  const [kind, setKind] = useState<StockChangeKind>('take')
  const [expires, setExpires] = useState('')
  // One of many packages is what usually goes.
  const amount = useAmountInput(unit, item.packages?.size)
  const come = usePackageInput(unit, { count: 1, size: item.pack })
  const isAdding = kind === 'add'
  const sum = isAdding ? come.amount || null : amount.amount
  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        event.stopPropagation()
        if (sum === null || pending) return
        onChange({
          kind,
          amount: sum,
          ...(isAdding
            ? { pack: come.pack, ...(expires ? { expires_on: expires } : {}) }
            : {}),
        })
      }}
    >
      <Choices
        label={t('sheet.change')}
        options={KINDS.map((value) => ({ value, label: t(`sheet.${value}`) }))}
        value={kind}
        onChange={(value) => {
          setKind(value)
          // What is left is seldom one package.
          if (!amount.changed && value === 'set') amount.set(null)
        }}
      />
      <p className="text-sm/5 text-muted-foreground">
        {t(`sheet.explain.${kind}`)}
      </p>
      {isAdding ? (
        <PackageFields input={come} />
      ) : (
        <Field
          {...amount.field}
          label={`${t('sheet.amount')}, ${t(`unit.names.${unit}`)}`}
          onFocus={({ target }) => target.select()}
        />
      )}
      {isAdding && item.shelf_days !== null ? (
        <Field
          type="date"
          label={t('sheet.expires')}
          value={expires}
          onChange={({ target }) => setExpires(target.value)}
        />
      ) : null}
      <div className="grid gap-2 md:flex">
        <Button
          type="submit"
          disabled={!online || sum === null}
          pending={pending}
        >
          {t('sheet.save')}
        </Button>
        {item.at_home ? (
          <Button
            type="button"
            variant="secondary"
            disabled={!online || pending}
            onClick={() => onChange({ kind: 'set', amount: 0 })}
          >
            {t('sheet.gone')}
          </Button>
        ) : null}
      </div>
    </form>
  )
}

/** The bar codes the scanner knows the item by. */
function Barcodes({ item }: { item: StockItemDetails }) {
  const { t, i18n } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const state = openedFrom(useLocation())
  const unlink = useUnlinkStockBarcode({ mutation: { onSuccess: refresh } })
  if (!online && item.barcodes.length === 0) return null
  return (
    <section>
      <h3 className="pb-1 text-base font-bold">{t('sheet.barcodes')}</h3>
      <div className="divide-y divide-(--outline-variant)">
        {item.barcodes.map(({ id, code, pack }) => (
          <div key={id} className="flex items-center gap-1">
            <Row
              title={code}
              detail={
                item.unit
                  ? amountText(pack, item.unit, t, i18n.language)
                  : undefined
              }
            />
            <Button
              variant="ghost"
              size="icon"
              disabled={!online || unlink.isPending}
              aria-label={`${t('sheet.unlink')}: ${code}`}
              onClick={() => unlink.mutate({ barcodeId: id })}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        {online ? (
          <RowLink
            to={`${SCAN}?item=${item.id}`}
            state={state}
            icon={Barcode}
            plain
            title={t('sheet.link')}
          />
        ) : null}
      </div>
    </section>
  )
}

function History({
  item,
  day,
}: {
  item: StockItemDetails
  day: (date: string) => string
}) {
  const { t, i18n } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const [undoing, undo] = useState<StockMovementResponse | null>(null)
  const remove = useDeleteStockMovement({
    mutation: {
      onSuccess: () => {
        undo(null)
        return refresh()
      },
    },
  })
  if (item.history.length === 0) return null
  const what = ({ delta, level }: StockMovementResponse) => {
    if (level) return t('sheet.exactly', { level: t(`level.${level}`) })
    if (!item.unit) return ''
    const sum = amountText(Math.abs(delta ?? 0), item.unit, t, i18n.language)
    return `${(delta ?? 0) < 0 ? '−' : '+'}${sum}`
  }
  return (
    <section>
      <h3 className="pb-1 text-base font-bold">{t('sheet.history')}</h3>
      <div className="divide-y divide-(--outline-variant)">
        {item.history.map((row) => (
          <div key={row.id} className="flex items-center gap-1">
            <Row
              title={what(row)}
              detail={[
                row.meal ?? t(`sheet.reason.${row.reason}`),
                day(row.date),
                row.member,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
            <Button
              variant="ghost"
              size="icon"
              disabled={!online}
              aria-label={`${t('sheet.undo')}: ${what(row)}`}
              onClick={() => {
                remove.reset()
                undo(row)
              }}
            >
              <Undo2 />
            </Button>
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={undoing !== null}
        onOpenChange={() => undo(null)}
        title={t('sheet.undo')}
        text={`${undoing ? what(undoing) : ''}. ${t('sheet.undoText')}`}
        confirm={t('sheet.undo')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => {
          if (undoing) remove.mutate({ movementId: undoing.id })
        }}
      />
    </section>
  )
}
