import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  getStockHint,
  listStockItems,
  useCreateStorageOrder,
  useDeleteStorageOrder,
  useUpdateStorageOrder,
  type OrderState,
  type ShoppingLineResponse,
  type StockUnit,
  type StorageOrderResponse,
} from '@/api/generated'
import { Choices } from '@/components/Choices'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Plus } from 'lucide-react'
import { sameName } from '@/components/names'
import { NoteField } from '@/components/NoteField'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { NAME_MAX, ORDER_NOTE_MAX } from './limits'
import { LinkField } from './LinkField'
import { linkOf, STAGES } from './orders'
import { PackageFields } from './PackageFields'
import { ReceivedDialog } from './ReceivedDialog'
import { RemoveLine } from './RemoveLine'
import { startOf, usePackageInput } from './usePackageInput'
import { useRefreshStorage } from './useRefreshStorage'

const UNITS: readonly StockUnit[] = ['pcs', 'g', 'ml']

/** A new order, or everything about one: here it can also be put at any stage. A `line` is
 * a thing of the storage that runs out: it becomes an order once something is changed.
 * With `added` it is on the list already, and closing the form loses nothing. */
export function OrderSheet({
  order,
  line,
  added = false,
  onClose,
}: {
  order?: StorageOrderResponse
  line?: ShoppingLineResponse
  added?: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const before = {
    name: order?.name ?? line?.name ?? '',
    url: order?.url ?? line?.order_url ?? '',
    note: order?.note ?? '',
    state: order?.state ?? ('to_order' satisfies OrderState),
  }
  const [form, setForm] = useState<typeof before>(before)
  /** The thing of the storage it is about: counted in its own unit. */
  const [known, setKnown] = useState<{
    id: string
    name: string
    unit: StockUnit | null
  } | null>(
    order?.item ??
      (line?.item_id
        ? { id: line.item_id, name: line.name, unit: line.unit }
        : null),
  )
  const isTied = !!order?.item || !!line
  const [how, setHow] = useState<StockUnit>(order?.unit ?? 'pcs')
  /** How much is asked only when the member wants to say it. */
  const [isCounted, setCounted] = useState(!!order?.amount)
  // A guess may come after the member has chosen.
  const isChosen = useRef(!!order?.unit)
  const unit = known ? known.unit : how
  const start = order ?? line
  const now = usePackageInput(unit ?? 'pcs', startOf(start))
  const [edited, setEdited] = useState(false)
  const [removing, setRemoving] = useState(false)
  /** Saved, and asked what to do with what has come. */
  const [received, setReceived] = useState<StorageOrderResponse | null>(null)
  const isComing = form.state === 'received' && before.state !== 'received'
  const mutation = {
    onSuccess: (saved: StorageOrderResponse | void) => {
      if (isComing && saved) {
        // Refreshed when that window closes: this row may be gone by then.
        setReceived(saved)
        return undefined
      }
      onClose()
      return refresh()
    },
  }
  const create = useCreateStorageOrder({ mutation })
  const update = useUpdateStorageOrder({ mutation })
  const remove = useDeleteStorageOrder({
    mutation: {
      onSuccess: () => {
        onClose()
        return refresh()
      },
    },
  })
  const pending = create.isPending || update.isPending
  const error = create.error ?? update.error
  const set = (changes: Partial<typeof before>) => {
    setForm({ ...form, ...changes })
  }
  const name = form.name.trim()
  const url = linkOf(form.url)
  const isLinkOk = url !== null || form.url.trim() === ''
  const isSaid = !!start?.amount || (edited && now.changed)
  // A count without a size would be lost without a word; no count says nothing at all.
  const isSized = !isSaid || !unit || !now.count.amount || !!now.amount
  const valid = name !== '' && isLinkOk && isSized && (!unit || now.ok)
  const changed =
    name !== before.name ||
    form.url.trim() !== before.url ||
    form.note.trim() !== before.note ||
    (unit !== null && edited && now.changed) ||
    (isSaid && how !== (order?.unit ?? 'pcs')) ||
    form.state !== before.state
  /** The name says whether the thing is kept already, and if not, how such are counted. */
  const lookUp = async () => {
    if (isTied || !name || !online) return
    try {
      const { items } = await listStockItems({ q: name, limit: 20, offset: 0 })
      const same = sameName(items, name) ?? null
      setKnown(same)
      if (same) {
        if (!now.size.changed && !start?.pack) now.size.set(same.pack)
        return
      }
      if (isChosen.current) return
      const usual = await getStockHint({ name })
      if (usual.unit && !isChosen.current) setHow(usual.unit)
    } catch {
      // The form works without it.
    }
  }
  const onOpen = useEffectEvent(() => void lookUp())
  useEffect(() => queueMicrotask(() => onOpen()), [])
  const submit = () => {
    if (!valid || pending) return
    if ((order || line) && !changed) {
      onClose()
      return
    }
    const data = {
      name,
      url,
      note: form.note.trim() || null,
      ...(known && !order?.item ? { item_id: known.id } : {}),
      ...(isSaid && unit
        ? now.amount
          ? { amount: now.amount, unit, pack: now.pack }
          : { amount: null, unit: null, pack: null }
        : {}),
      // Received is said by the window that follows.
      state: isComing ? before.state : form.state,
    }
    if (order) update.mutate({ orderId: order.id, data })
    else create.mutate({ data })
  }
  if (received)
    return (
      <ReceivedDialog
        order={received}
        onClose={() => {
          onClose()
          void refresh()
        }}
      />
    )
  return (
    <GuardedSheet
      changed={changed}
      text={s('orders.unsaved')}
      canSave={valid}
      saving={pending}
      onSave={submit}
      onClose={onClose}
    >
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onInput={() => setEdited(true)}
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          event.stopPropagation()
          submit()
        }}
      >
        <DialogTitle>
          {s(order || line ? 'orders.one' : 'orders.new')}
        </DialogTitle>
        {added ? (
          <p className="text-sm/5 text-muted-foreground">
            {s('shopping.aboutText')}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        <Field
          label={s('orders.name')}
          value={form.name}
          maxLength={NAME_MAX}
          autoComplete="off"
          autoFocus={!order && !line}
          onChange={({ target }) => {
            set({ name: target.value })
            if (!isTied) setKnown(null)
          }}
          onBlur={() => void lookUp()}
        />
        {!known && !isCounted ? (
          // A chair needs none of it, so it is out of the way.
          <button
            type="button"
            className="-my-1 -ml-1 inline-flex min-h-10 items-center gap-1.5 justify-self-start rounded-md px-1 text-sm/5 text-muted-foreground outline-none focus-visible:outline-2 focus-visible:outline-focus"
            onClick={() => setCounted(true)}
          >
            <Plus aria-hidden="true" className="size-4 shrink-0" />
            {s('orders.howMuch')}
          </button>
        ) : null}
        {!known && isCounted ? (
          <Choices
            label={s('unit.label')}
            options={UNITS.map((value) => ({
              value,
              label: s(`unit.how.${value}`),
            }))}
            value={how}
            onChange={(value) => {
              isChosen.current = true
              setHow(value)
            }}
          />
        ) : null}
        {unit && (known || isCounted) ? <PackageFields input={now} /> : null}
        <Choices
          // Two by two: four long names have no room in one row.
          className="grid-flow-row grid-cols-2"
          label={s('orders.stateLabel')}
          options={STAGES.map((value) => ({
            value,
            label: s(`orders.state.${value}`),
          }))}
          value={form.state}
          onChange={(state) => set({ state })}
        />
        <LinkField value={form.url} onChange={(link) => set({ url: link })} />
        <NoteField
          label={s('orders.note')}
          hint={s('orders.noteHint')}
          value={form.note}
          maxLength={ORDER_NOTE_MAX}
          onChange={({ target }) => set({ note: target.value })}
        />
        <DialogFooter>
          <Button
            type="submit"
            pending={pending}
            disabled={!online || !name || !isLinkOk || !isSized}
          >
            {t('common.save')}
          </Button>
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={pending}>
              {t(added ? 'common.close' : 'common.cancel')}
            </Button>
          </DialogClose>
          {order || line ? (
            <Button
              type="button"
              variant="destructive"
              disabled={!online || pending}
              onClick={() => setRemoving(true)}
            >
              {s(line ? 'shopping.removeYes' : 'item.delete')}
            </Button>
          ) : null}
        </DialogFooter>
      </form>
      {line && removing ? (
        <RemoveLine
          line={line}
          onClose={() => setRemoving(false)}
          onRemoved={onClose}
        />
      ) : null}
      {order ? (
        <ConfirmDialog
          open={removing}
          onOpenChange={setRemoving}
          title={s('orders.deleteTitle', { name: order.name })}
          text={s('orders.deleteText')}
          confirm={s('item.delete')}
          pending={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate({ orderId: order.id })}
        />
      ) : null}
    </GuardedSheet>
  )
}
