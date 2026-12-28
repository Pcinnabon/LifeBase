import { useMutation } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { flushSync } from 'react-dom'
import {
  ErrorCode,
  getStockHint,
  listStockItems,
  useAddToShoppingList,
  createStockItem,
  useDeleteStockItem,
  useUpdateStockItem,
  uploadStockPhoto,
  type StockItemCreate,
  type StockItemDetails,
  type StockItemResponse,
  type StockLevel,
  type StockUnit,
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
import { amountText, leftText } from './amounts'
import { CategoryChips } from './CategoryChips'
import { PhotoBox } from './ItemPhoto'
import { HOWS, NAME_MAX, type How } from './limits'
import { PackageFields } from './PackageFields'
import { useAmountInput } from './useAmountInput'
import { useCategoryChoice } from './useCategoryChoice'
import { usePackageInput } from './usePackageInput'
import { useRefreshStorage } from './useRefreshStorage'

/** A new item, or everything about one except how much there is. With `toBuy` it goes to
 * the shopping list with the amount to buy; of a thing that is kept already nothing more
 * is asked. */
export function ItemForm({
  item,
  name: givenName = '',
  toBuy = false,
  onSaved,
  onClose,
}: {
  item?: StockItemDetails
  /** What was looked for and not found. */
  name?: string
  toBuy?: boolean
  onSaved?: () => void
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('storage')
  const { language } = i18n
  const online = useOnline()
  const refresh = useRefreshStorage()
  const [name, setName] = useState(item?.name ?? givenName)
  const [how, setHow] = useState<How>(item ? (item.unit ?? 'level') : 'pcs')
  const [touched, setTouched] = useState(false)
  const [categoryId, setCategoryId] = useState(item?.category_id ?? null)
  const category = useCategoryChoice(categoryId, (id) => {
    setTouched(true)
    setCategoryId(id)
  })
  const [photo, setPhoto] = useState<{ file: Blob; url: string } | null>(null)
  /** What is typed is kept already. */
  const [known, setKnown] = useState<StockItemResponse | null>(null)
  const [level, setLevel] = useState<StockLevel>('enough')
  const unit: StockUnit = how === 'level' ? 'pcs' : how
  const now = usePackageInput(unit, { count: 1, size: null })
  // A new item: in packages when their size is known.
  const enough = useAmountInput(now.pack ? 'pcs' : unit)
  const pack = useAmountInput(unit, item?.pack)
  const shelf = useAmountInput('pcs', item?.shelf_days)
  const [deleting, setDeleting] = useState(false)
  const mutation = {
    onSuccess: () => {
      onClose()
      onSaved?.()
      showToast({
        text: s(toBuy ? 'sheet.inList' : 'item.saved'),
        section: 'storage',
      })
      return refresh()
    },
  }
  const buy = useAddToShoppingList({ mutation })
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
    onSuccess: ({ id }) => (toBuy ? addToList(id) : mutation.onSuccess()),
  })
  const update = useUpdateStockItem({ mutation })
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
    create.isPending || update.isPending || buy.isPending || category.pending
  const error = create.error ?? update.error ?? buy.error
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
  }
  const trimmed = name.trim()
  // A count without a size would be lost without a word.
  const isSized = unit === 'pcs' || !now.count.changed || now.size.amount
  const fields = [enough, pack, shelf, now]
  const valid = trimmed !== '' && !!isSized && fields.every(({ ok }) => ok)
  const changed =
    trimmed !== (item?.name ?? givenName) ||
    fields.some((field) => field.changed) ||
    !!category.draft?.trim() ||
    !!photo ||
    (item
      ? how !== (item.unit ?? 'level') || categoryId !== item.category_id
      : false)
  /** The thing with this name, if there is one: only how much to buy is asked then. */
  const findKept = async () => {
    const { items } = await listStockItems({ q: trimmed, limit: 20, offset: 0 })
    const same = sameName(items, trimmed) ?? null
    setKnown(same)
    if (same) {
      setHow(same.unit ?? 'level')
      if (!now.size.changed) now.size.set(same.pack)
    }
    return same
  }
  /** The name says how such things are usually kept; what was chosen stays. */
  const hint = async () => {
    if (item || !trimmed || !online) return
    try {
      if (toBuy && (await findKept())) return
      if (touched) return
      const usual = await getStockHint({ name: trimmed })
      setHow(usual.unit ?? 'level')
      setCategoryId(usual.category_id)
      shelf.set(usual.shelf_days)
    } catch {
      // The form works without it.
    }
  }
  const wanted = enough.amount ? enough.amount * (now.pack ?? 1) : null
  const measure = how === 'level' ? null : how
  const addToList = (id: string) =>
    buy.mutate({
      data: { item_id: id, amount: measure ? now.amount || null : null },
    })
  const submit = async () => {
    if (!valid || pending) return
    if (known) {
      addToList(known.id)
      return
    }
    // The name may be typed and saved at once, without leaving its field.
    if (toBuy && (await findKept().catch(() => null))) return
    const chosen = await category.settle()
    if (chosen === undefined) return
    const data = {
      name: trimmed,
      category_id: chosen,
      pack: measure && (item ? pack.amount || null : now.pack),
      shelf_days: shelf.amount || null,
    }
    if (item) {
      update.mutate({
        itemId: item.id,
        data: { ...data, ...(measure === item.unit ? {} : { unit: measure }) },
      })
      return
    }
    const there = measure
      ? { amount: toBuy ? null : now.amount, enough: wanted }
      : { level: toBuy ? ('none' as const) : level }
    create.mutate({ ...data, unit: measure, ...there })
  }
  const choose = (value: How) => {
    setTouched(true)
    setHow(value)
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
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          event.stopPropagation()
          void submit()
        }}
      >
        <DialogTitle>
          {s(item ? 'item.edit' : toBuy ? 'shopping.add' : 'item.add')}
        </DialogTitle>
        {error && !isTaken ? (
          <p role="alert" className="text-sm text-destructive">
            {isFull ? s('item.full') : errorMessage(t, error)}
          </p>
        ) : null}
        <Field
          label={s('item.name')}
          value={name}
          maxLength={NAME_MAX}
          autoComplete="off"
          autoFocus={!item}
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
            {s('shopping.known', { left: leftText(known, s, language) })}
          </p>
        ) : null}
        {/* What has a history is counted one way for good. */}
        {!known && (!item || item.history.length === 0) ? (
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
          </div>
        ) : null}
        {item || (toBuy && how === 'level') ? null : how === 'level' ? (
          <Levels value={level} onChange={setLevel} />
        ) : (
          <PackageFields input={now} />
        )}
        {known ? null : (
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
            {how === 'level' ? null : item ? (
              <Field
                {...pack.field}
                label={`${s('item.pack')}, ${s(`unit.names.${unit}`)}`}
                hint={s('item.packHint')}
              />
            ) : (
              <Field
                {...enough.field}
                label={`${s('buy.enough')}, ${s(`unit.names.${now.pack ? 'pcs' : unit}`)}`}
                hint={
                  now.pack && wanted
                    ? s('buy.packs', {
                        size: amountText(now.pack, unit, s, language),
                        total: amountText(wanted, unit, s, language),
                      })
                    : s('buy.newHint')
                }
              />
            )}
            <Field
              {...shelf.field}
              inputMode="numeric"
              label={s('item.shelf')}
              hint={s('item.shelfHint')}
            />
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
              {t('common.cancel')}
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
