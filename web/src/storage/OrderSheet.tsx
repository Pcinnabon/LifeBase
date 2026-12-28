import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useCreateStorageOrder,
  useDeleteStorageOrder,
  useUpdateStorageOrder,
  type OrderState,
  type StorageOrderResponse,
} from '@/api/generated'
import { Choices } from '@/components/Choices'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { sameName } from '@/components/names'
import { NoteField } from '@/components/NoteField'
import { SuggestField } from '@/components/SuggestField'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { NAME_MAX, ORDER_NOTE_MAX } from './limits'
import { LinkField } from './LinkField'
import { linkOf } from './orders'
import { PackageFields } from './PackageFields'
import { useItemNames } from './useItemNames'
import { startOf, usePackageInput } from './usePackageInput'
import { useRefreshStorage } from './useRefreshStorage'

/** A new order, or everything about one. It may be about an item: then what comes fills it
 * up. With `added` it is on the list already, and closing the form loses nothing. */
export function OrderSheet({
  order,
  added = false,
  onClose,
}: {
  order?: StorageOrderResponse
  added?: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const before = {
    name: order?.name ?? '',
    url: order?.url ?? '',
    note: order?.note ?? '',
    due: order?.due_on ?? '',
    item: order?.item?.name ?? '',
    state: order?.state ?? ('to_order' satisfies OrderState),
  }
  const [form, setForm] = useState<typeof before>(before)
  const typedItem = form.item.trim()
  const found = useItemNames(typedItem)
  // The one it has already needs no search.
  const item =
    order?.item && typedItem === order.item.name
      ? order.item
      : sameName(found, typedItem)
  const unit = item?.unit ?? null
  const now = usePackageInput(
    unit ?? 'pcs',
    startOf(order?.item ? { ...order.item, amount: order.amount } : undefined),
  )
  const [itemChecked, setItemChecked] = useState(false)
  const [edited, setEdited] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const mutation = {
    onSuccess: () => {
      onClose()
      return refresh()
    },
  }
  const create = useCreateStorageOrder({ mutation })
  const update = useUpdateStorageOrder({ mutation })
  const remove = useDeleteStorageOrder({ mutation })
  const pending = create.isPending || update.isPending
  const error = create.error ?? update.error
  const set = (changes: Partial<typeof before>) => {
    setForm({ ...form, ...changes })
  }
  const name = form.name.trim()
  const url = linkOf(form.url)
  const isLinkOk = url !== null || form.url.trim() === ''
  const isItemOk = !!item || typedItem === ''
  const valid = name !== '' && isLinkOk && isItemOk && (!unit || now.ok)
  const changed =
    name !== before.name ||
    form.url.trim() !== before.url ||
    form.note.trim() !== before.note ||
    form.due !== before.due ||
    typedItem !== before.item ||
    (unit !== null && edited && now.changed) ||
    form.state !== before.state
  const submit = () => {
    setItemChecked(true)
    if (!valid || pending) return
    const data = {
      name,
      item_id: item?.id ?? null,
      amount: unit ? now.amount || null : null,
      url,
      note: form.note.trim() || null,
      due_on: form.due || null,
      state: form.state,
    }
    if (!order) create.mutate({ data })
    else if (changed) update.mutate({ orderId: order.id, data })
    else onClose()
  }
  // Receiving asks a question of its own, so it is not chosen here.
  const states: OrderState[] =
    order?.state === 'received'
      ? ['to_order', 'ordered', 'received']
      : ['to_order', 'ordered']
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
        <DialogTitle>{s(order ? 'orders.one' : 'orders.new')}</DialogTitle>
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
          autoFocus={!order}
          onChange={({ target }) => set({ name: target.value })}
        />
        <Choices
          label={s('orders.stateLabel')}
          options={states.map((value) => ({
            value,
            label: s(`orders.state.${value}`),
          }))}
          value={form.state}
          onChange={(state) => set({ state })}
        />
        <LinkField value={form.url} onChange={(link) => set({ url: link })} />
        <Field
          type="date"
          label={s('orders.dueLabel')}
          value={form.due}
          onChange={({ target }) => set({ due: target.value })}
        />
        <SuggestField
          label={s('orders.item')}
          hint={s('orders.itemHint')}
          names={found.map((one) => one.name)}
          value={form.item}
          maxLength={NAME_MAX}
          autoComplete="off"
          error={itemChecked && !isItemOk ? s('orders.noItem') : undefined}
          onChange={(text) => {
            setItemChecked(false)
            set({ item: text })
            const chosen = sameName(found, text)
            if (chosen && !now.size.changed) now.size.set(chosen.pack)
          }}
          onBlur={() => setItemChecked(true)}
        />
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
            disabled={!online || !name || !isLinkOk || !isItemOk}
          >
            {t('common.save')}
          </Button>
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={pending}>
              {t(added ? 'common.close' : 'common.cancel')}
            </Button>
          </DialogClose>
          {order ? (
            <Button
              type="button"
              variant="destructive"
              disabled={!online || pending}
              onClick={() => setDeleting(true)}
            >
              {s('item.delete')}
            </Button>
          ) : null}
        </DialogFooter>
      </form>
      {order ? (
        <ConfirmDialog
          open={deleting}
          onOpenChange={setDeleting}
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
