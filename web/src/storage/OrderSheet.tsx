import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useCreateStorageOrder,
  useDeleteStorageOrder,
  useUpdateStorageOrder,
  type OrderState,
  type ShoppingLineResponse,
  type StorageOrderResponse,
} from '@/api/generated'
import { Choices } from '@/components/Choices'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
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
  // How much is said only of what is counted in the storage.
  const measured = order?.item ? { ...order.item, amount: order.amount } : line
  const unit = measured?.unit ?? null
  const now = usePackageInput(unit ?? 'pcs', startOf(measured))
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
  const valid = name !== '' && isLinkOk && (!unit || now.ok)
  const changed =
    name !== before.name ||
    form.url.trim() !== before.url ||
    form.note.trim() !== before.note ||
    (unit !== null && edited && now.changed) ||
    form.state !== before.state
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
      ...(unit ? { amount: now.amount || null } : {}),
      // Received is said by the window that follows.
      state: isComing ? before.state : form.state,
    }
    if (order) update.mutate({ orderId: order.id, data })
    else create.mutate({ data: { ...data, item_id: line?.item_id ?? null } })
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
          onChange={({ target }) => set({ name: target.value })}
        />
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
        {unit ? <PackageFields input={now} /> : null}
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
            disabled={!online || !name || !isLinkOk}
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
