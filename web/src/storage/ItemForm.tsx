import { useMutation } from '@tanstack/react-query'
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { flushSync } from 'react-dom'
import {
  ErrorCode,
  getStockHint,
  listStockItems,
  markShoppingRow,
  useAddToShoppingList,
  useReceiveStorageOrder,
  createStockItem,
  useDeleteStockItem,
  useUpdateStockItem,
  uploadStockPhoto,
  type ShoppingLineResponse,
  type StockItemCreate,
  type StockItemDetails,
  type StockItemResponse,
  type StockLevel,
  type StockUnit,
  type StorageOrderResponse,
} from '@/api/generated'
import { hasCode } from '@/api/http'
import { Choices } from '@/components/Choices'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { sameName } from '@/components/names'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { STOCK_GONE } from './addresses'
import { leftText } from './amounts'
import { CategoryChips } from './CategoryChips'
import { PhotoBox } from './ItemPhoto'
import { Remember } from '@/components/Remember'
import { LinkField } from './LinkField'
import { linkOf } from './orders'
import { HOWS, NAME_MAX, type How } from './limits'
import { RangeFields } from './RangeFields'
import { PackageFields } from './PackageFields'
import { useAmountInput } from './useAmountInput'
import { useCategoryChoice } from './useCategoryChoice'
import { useEnoughInput } from './useEnoughInput'
import { startOf, usePackageInput } from './usePackageInput'
import { useRefreshStorage } from './useRefreshStorage'

/** A new item, or everything about one except how much there is. With `toBuy` it goes to
 * the shopping list with the amount to buy; of a thing that is kept already nothing more
 * is asked. With `line` it stands in the list already, so closing the form loses nothing;
 * a line that was only words becomes the item. */
export function ItemForm({
  item,
  name = '',
  toBuy = false,
  line,
  order,
  onClose,
}: {
  item?: StockItemDetails
  /** What was looked for and not found. */
  name?: string
  toBuy?: boolean
  line?: ShoppingLineResponse
  /** An order that has come: of a thing that is kept already only how much is asked. */
  order?: StorageOrderResponse
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('storage')
  const { language } = i18n
  const online = useOnline()
  const refresh = useRefreshStorage()
  const givenName =
    item?.name ?? line?.name ?? order?.item?.name ?? order?.name ?? name
  const [typed, setName] = useState(givenName)
  /** The thing it is about, when that is known from the start. */
  const kept = line?.item_id
    ? { ...line, id: line.item_id }
    : order?.item
      ? { ...order.item, amount: order.amount }
      : undefined
  const counted = item ?? kept
  const [how, setHow] = useState<How>(
    counted ? (counted.unit ?? 'level') : (order?.unit ?? 'pcs'),
  )
  /** By the member, not by a hint. */
  const [edited, setEdited] = useState(false)
  const [touched, setTouched] = useState(false)
  // A hint may come after the member has chosen.
  const isTouched = useRef(false)
  const [categoryId, setCategoryId] = useState(item?.category_id ?? null)
  const category = useCategoryChoice(categoryId, (id) => {
    setTouched(true)
    isTouched.current = true
    setCategoryId(id)
  })
  const [photo, setPhoto] = useState<{ file: Blob; url: string } | null>(null)
  // What has come by an order usually comes so again.
  const startByOrder = item?.by_order ?? !!order
  const startUrl = item?.order_url ?? order?.url ?? ''
  const [byOrder, setByOrder] = useState(startByOrder)
  const [url, setUrl] = useState(startUrl)
  const [ask, setAsk] = useState(item?.ask ?? true)
  /** What is typed is kept already. */
  const [known, setKnown] = useState<StockItemResponse | null>(null)
  const [level, setLevel] = useState<StockLevel>(
    item && !item.at_home ? 'none' : 'enough',
  )
  const unit: StockUnit = how === 'level' ? 'pcs' : how
  const now = usePackageInput(unit, startOf(kept ?? order))
  const pack = useAmountInput(unit, item?.pack)
  // In packages when their size is known.
  const size = item ? (unit === 'pcs' ? null : pack.amount || null) : now.pack
  const enough = useEnoughInput(unit, size)
  /** Counted in another way from now on: what was said in the old one is asked again. */
  const isRecounted = !!item && how !== (item.unit ?? 'level')
  const hasHistory = !!item && item.history.length > 0
  /** By a receipt or a bar code: with the size of a package it stays so. */
  const isKnownInShops = !!item && item.names.length + item.barcodes.length > 0
  /** How much there is now, in the new unit. */
  const left = useAmountInput(unit)
  const shelf = useAmountInput('pcs', item?.shelf_days)
  const [deleting, setDeleting] = useState(false)
  /** A thing that is kept already may be meant. */
  const mayBeKept = toBuy || !!order
  const mutation = {
    onSuccess: () => {
      onClose()
      showToast({
        text: s(
          order
            ? 'orders.added'
            : toBuy && !line
              ? 'sheet.inList'
              : 'item.saved',
        ),
        section: 'storage',
      })
      return refresh()
    },
  }
  const buy = useAddToShoppingList({
    mutation: {
      onSuccess: async () => {
        // The item has taken the place of the words.
        if (line && !kept) {
          await markShoppingRow({
            row_id: line.row_id,
            state: 'removed',
          }).catch(() => undefined)
        }
        return mutation.onSuccess()
      },
    },
  })
  // Nothing keeps the picture in memory once it is changed or the form is closed.
  const photoUrl = photo?.url
  useEffect(
    () => () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl)
    },
    [photoUrl],
  )
  const create = useMutation({
    mutationFn: async (data: StockItemCreate) => {
      const created = await createStockItem(data)
      if (photo) {
        // The thing is there; its photo can be added again in its card.
        await uploadStockPhoto(created.id, { file: photo.file }).catch(() =>
          showToast({
            text: s('photo.notSaved'),
            section: 'storage',
            failed: true,
          }),
        )
      }
      return created
    },
    onSuccess: ({ id }) =>
      toBuy ? addToList(id) : order ? takeIn(id) : mutation.onSuccess(),
  })
  const update = useUpdateStockItem({ mutation })
  const receive = useReceiveStorageOrder({ mutation })
  const remove = useDeleteStockItem({
    mutation: {
      onSuccess: () => {
        onClose()
        showToast({ text: s('item.deleted'), section: 'storage' })
        return refresh()
      },
    },
  })
  const pending =
    create.isPending ||
    update.isPending ||
    buy.isPending ||
    receive.isPending ||
    category.pending
  const error = create.error ?? update.error ?? buy.error ?? receive.error
  const isTaken = hasCode(error, ErrorCode.storage_name_exists)
  const isFull = hasCode(error, ErrorCode.storage_limit_reached)
  const navigate = useNavigate()
  const openGone = () => {
    // An open form keeps the member on the page, so it goes first.
    flushSync(onClose)
    void navigate(STOCK_GONE)
  }
  const clearError = () => {
    create.reset()
    update.reset()
    buy.reset()
    receive.reset()
  }
  const trimmed = typed.trim()
  const keptId = known?.id ?? (trimmed === kept?.name ? kept.id : null)
  // A count without a size would be lost without a word.
  const isSized =
    unit === 'pcs' ||
    now.size.amount ||
    !(now.count.changed || (order && how !== 'level'))
  const fields = [
    pack,
    shelf,
    now,
    ...(!item || isRecounted ? [enough] : []),
    ...(isRecounted ? [left] : []),
  ]
  const orderUrl = byOrder ? linkOf(url) : null
  const valid =
    trimmed !== '' &&
    !!isSized &&
    fields.every(({ ok }) => ok) &&
    (!isRecounted || !hasHistory || how === 'level' || left.amount !== null) &&
    // An order that has come has come with something.
    (!order || how === 'level' || !!now.amount) &&
    (!byOrder || !!orderUrl || url.trim() === '')
  const changed =
    (edited &&
      (trimmed !== givenName ||
        fields.some((field) => field.changed) ||
        url.trim() !== startUrl)) ||
    byOrder !== startByOrder ||
    ask !== (item?.ask ?? true) ||
    !!category.draft?.trim() ||
    !!photo ||
    (item
      ? how !== (item.unit ?? 'level') || categoryId !== item.category_id
      : touched)
  /** The thing with this name, if there is one: only how much to buy is asked then. */
  const findKept = async () => {
    const { items } = await listStockItems({ q: trimmed, limit: 20, offset: 0 })
    const same = sameName(items, trimmed) ?? null
    setKnown(same)
    if (same) {
      setHow(same.unit ?? 'level')
      if (!now.size.changed && !kept && !order?.pack) now.size.set(same.pack)
    }
    return same
  }
  /** The name says how such things are usually kept; what was chosen stays. */
  const hint = async () => {
    if (item || !trimmed || !online) return
    try {
      if (mayBeKept && (await findKept())) return
      const usual = await getStockHint({ name: trimmed })
      if (isTouched.current) return
      // Never "by eye" on its own: the fields for how many and how much would be gone.
      if (usual.unit && !order?.unit) setHow(usual.unit)
      setCategoryId(usual.category_id)
      shelf.set(usual.shelf_days)
    } catch {
      // The form works without it.
    }
  }
  // A name that is given is a name typed.
  const onOpen = useEffectEvent(() => {
    if (mayBeKept && givenName) void hint()
  })
  useEffect(() => queueMicrotask(() => onOpen()), [])
  const measure = how === 'level' ? null : how
  const addToList = (id: string) =>
    buy.mutate({
      data: { item_id: id, amount: measure ? now.amount || null : null },
    })
  const takeIn = (id: string) => {
    if (!order) return
    receive.mutate({
      orderId: order.id,
      data: {
        item_id: id,
        ...(measure ? { amount: now.amount || null, pack: now.pack } : {}),
      },
    })
  }
  const submit = async () => {
    if (!valid || pending) return
    if (keptId) {
      if (order) takeIn(keptId)
      else addToList(keptId)
      return
    }
    // The name may be typed and saved at once, without leaving its field.
    if (mayBeKept && (await findKept().catch(() => null))) return
    const chosen = await category.settle()
    if (chosen === undefined) return
    const data = {
      name: trimmed,
      category_id: chosen,
      pack: measure && (item ? pack.amount || null : now.pack),
      shelf_days: shelf.amount || null,
      by_order: byOrder,
      order_url: orderUrl,
    }
    const range = { enough: enough.total, minimum: enough.least }
    if (item) {
      update.mutate({
        itemId: item.id,
        data: {
          ...data,
          ask,
          ...(isRecounted ? { unit: measure, ...(measure ? range : {}) } : {}),
          ...(isRecounted && hasHistory
            ? { recount: measure ? { amount: left.amount } : { level } }
            : {}),
        },
      })
      return
    }
    const there = measure
      ? { amount: toBuy || order ? null : now.amount, ...range }
      : { level: toBuy || order ? ('none' as const) : level }
    create.mutate({ ...data, unit: measure, ...there })
  }
  const choose = (value: How) => {
    setTouched(true)
    isTouched.current = true
    setHow(value)
    // The old size says nothing in another unit.
    if (item) pack.set(value === (item.unit ?? 'level') ? item.pack : null)
  }
  return (
    <GuardedSheet
      changed={changed}
      text={s(item ? 'item.unsaved' : 'item.unsavedNew')}
      canSave={valid}
      saving={pending}
      onSave={() => void submit()}
      onClose={onClose}
    >
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onInput={() => setEdited(true)}
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          event.stopPropagation()
          void submit()
        }}
      >
        <DialogTitle>
          {s(
            item
              ? 'item.edit'
              : line
                ? 'shopping.about'
                : order
                  ? 'orders.formTitle'
                  : toBuy
                    ? 'shopping.add'
                    : 'item.add',
          )}
        </DialogTitle>
        {line ? (
          <p className="text-sm/5 text-muted-foreground">
            {s('shopping.aboutText')}
          </p>
        ) : null}
        {error && !isTaken ? (
          <p role="alert" className="text-sm text-destructive">
            {isFull ? s('item.full') : errorMessage(t, error)}
          </p>
        ) : null}
        <Field
          label={s('item.name')}
          value={typed}
          maxLength={NAME_MAX}
          autoComplete="off"
          autoFocus={!givenName}
          error={isTaken ? errorMessage(t, error) : undefined}
          onChange={({ target }) => {
            setName(target.value)
            setKnown(null)
            if (error) clearError()
          }}
          onBlur={() => void hint()}
        />
        {known ? (
          <p role="status" className="text-sm/5 text-muted-foreground">
            {known.at_home
              ? s(order ? 'orders.known' : 'shopping.known', {
                  left: leftText(known, s, language),
                })
              : s(order ? 'orders.knownGone' : 'shopping.knownGone')}
          </p>
        ) : null}
        {keptId ? null : (
          <div className="grid gap-2">
            <Choices
              label={s('unit.label')}
              options={HOWS.map((value) => ({
                value,
                label: s(`unit.how.${value}`),
              }))}
              value={how}
              onChange={choose}
            />
            {how === 'level' ? (
              <p className="text-sm/5 text-muted-foreground">
                {s('unit.levelText')}
              </p>
            ) : null}
            {isRecounted && hasHistory ? (
              <p
                role="status"
                className="rounded-md bg-muted px-4 py-3 text-sm/5"
              >
                {[
                  s('unit.again'),
                  item.recipes.length > 0
                    ? s('unit.againRecipes', { names: item.recipes.join(', ') })
                    : null,
                  item.order ? s('unit.againOrder') : null,
                ]
                  .filter(Boolean)
                  .join(' ')}
              </p>
            ) : null}
          </div>
        )}
        {item ? (
          !isRecounted || !hasHistory ? null : how === 'level' ? (
            <Levels value={level} onChange={setLevel} label={s('unit.now')} />
          ) : (
            <Field
              {...left.field}
              label={`${s('unit.now')}, ${s(`unit.names.${unit}`)}`}
            />
          )
        ) : (toBuy || order) && how === 'level' ? null : how === 'level' ? (
          <Levels value={level} onChange={setLevel} />
        ) : (
          <PackageFields input={now} mayBeSized={!keptId} />
        )}
        {keptId ? null : (
          <>
            <CategoryChips choice={category} />
            {item ? null : (
              <PhotoBox
                url={photo?.url ?? null}
                name={trimmed}
                disabled={!online || pending}
                onPick={(file) =>
                  setPhoto({ file, url: URL.createObjectURL(file) })
                }
                onRemove={() => setPhoto(null)}
              />
            )}
            {toBuy ? null : (
              <div className="grid gap-2">
                <Choices
                  label={s('item.from')}
                  options={[
                    { value: 'shop', label: s('item.fromShop') },
                    { value: 'order', label: s('item.fromOrder') },
                  ]}
                  value={byOrder ? 'order' : 'shop'}
                  onChange={(value) => setByOrder(value === 'order')}
                />
                <p className="text-sm/5 text-muted-foreground">
                  {s(byOrder ? 'item.fromOrderText' : 'item.fromShopText')}
                </p>
              </div>
            )}
            {byOrder ? <LinkField value={url} onChange={setUrl} /> : null}
            {how !== 'level' && item ? (
              <Field
                {...pack.field}
                label={`${s('item.pack')}, ${s(`unit.names.${unit}`)}`}
                hint={s(
                  isRecounted && unit !== 'pcs' && isKnownInShops
                    ? 'item.packAgain'
                    : 'item.packHint',
                )}
              />
            ) : null}
            {how !== 'level' && (!item || isRecounted) ? (
              <RangeFields
                input={enough}
                unit={unit}
                pack={size}
                byOrder={byOrder}
              />
            ) : null}
            <Field
              {...shelf.field}
              inputMode="numeric"
              label={s('item.shelf')}
              hint={s('item.shelfHint')}
            />
            {item ? (
              <Remember
                label={s('item.ask')}
                text={s('item.askText')}
                checked={ask}
                onChange={setAsk}
              />
            ) : null}
          </>
        )}
        <DialogFooter>
          {isFull ? (
            <Button type="button" onClick={openGone}>
              {s('item.openGone')}
            </Button>
          ) : (
            <Button
              type="submit"
              pending={pending}
              disabled={!online || !trimmed || !isSized || isTaken}
            >
              {t('common.save')}
            </Button>
          )}
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={pending}>
              {t(line ? 'common.close' : 'common.cancel')}
            </Button>
          </DialogClose>
          {item ? (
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
      {item ? (
        <ConfirmDialog
          open={deleting}
          onOpenChange={setDeleting}
          title={s('item.deleteTitle', { name: item.name })}
          text={s('item.deleteText')}
          confirm={s('item.delete')}
          pending={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate({ itemId: item.id })}
        />
      ) : null}
    </GuardedSheet>
  )
}

const LEVELS = ['enough', 'low', 'none'] as const

/** Enough, low or none. */
export function Levels({
  value,
  onChange,
  disabled,
  label,
}: {
  value: StockLevel | undefined
  onChange: (level: StockLevel) => void
  disabled?: boolean
  label?: string
}) {
  const { t } = useTranslation('storage')
  return (
    <Choices
      label={label ?? t('sheet.set')}
      options={LEVELS.map((level) => ({
        value: level,
        label: t(`level.${level}`),
      }))}
      value={value}
      onChange={onChange}
      disabled={disabled}
    />
  )
}
