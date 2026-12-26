import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { flushSync } from 'react-dom'
import {
  ErrorCode,
  getStockHint,
  useCreateStockItem,
  useDeleteStockItem,
  useUpdateStockItem,
  type StockItemDetails,
  type StockLevel,
  type StockUnit,
} from '@/api/generated'
import { hasCode } from '@/api/http'
import { Choices } from '@/components/Choices'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { STOCK_GONE } from './addresses'
import { amountText } from './amounts'
import { CategoryChips } from './CategoryChips'
import { HOWS, NAME_MAX, type How } from './limits'
import { PackageFields } from './PackageFields'
import { useAmountInput } from './useAmountInput'
import { usePackageInput } from './usePackageInput'
import { useRefreshStorage } from './useRefreshStorage'

/** A new item, or everything about one except how much there is. */
export function ItemForm({
  item,
  name: givenName = '',
  onClose,
}: {
  item?: StockItemDetails
  /** What was looked for and not found. */
  name?: string
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('storage')
  const { language } = i18n
  const online = useOnline()
  const refresh = useRefreshStorage()
  const [name, setName] = useState(item?.name ?? givenName)
  const [how, setHow] = useState<How>(item ? (item.unit ?? 'level') : 'pcs')
  const [category, setCategory] = useState(item?.category_id ?? null)
  const [level, setLevel] = useState<StockLevel>('enough')
  const [touched, setTouched] = useState(false)
  const unit: StockUnit = how === 'level' ? 'pcs' : how
  const now = usePackageInput(unit, { count: 1, size: null })
  const minimum = useAmountInput(unit, item?.minimum || null)
  const pack = useAmountInput(unit, item?.pack)
  const shelf = useAmountInput('pcs', item?.shelf_days)
  const [deleting, setDeleting] = useState(false)
  const mutation = {
    onSuccess: () => {
      onClose()
      showToast({ text: s('item.saved'), section: 'storage' })
      return refresh()
    },
  }
  const create = useCreateStockItem({ mutation })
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
  const pending = create.isPending || update.isPending
  const error = create.error ?? update.error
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
  }
  const trimmed = name.trim()
  // A count without a size would be lost without a word.
  const isSized = unit === 'pcs' || !now.count.changed || now.size.amount
  const fields = [minimum, pack, shelf, now]
  const valid = trimmed !== '' && !!isSized && fields.every(({ ok }) => ok)
  const changed =
    trimmed !== (item?.name ?? givenName) ||
    fields.some((field) => field.changed) ||
    (item
      ? how !== (item.unit ?? 'level') || category !== item.category_id
      : false)
  /** The name says how such things are usually kept; what was chosen stays. */
  const hint = async () => {
    if (item || touched || !trimmed || !online) return
    try {
      const usual = await getStockHint({ name: trimmed })
      setHow(usual.unit ?? 'level')
      setCategory(usual.category_id)
      shelf.set(usual.shelf_days)
    } catch {
      // The form works without it.
    }
  }
  const submit = () => {
    if (!valid || pending) return
    const data = {
      name: trimmed,
      category_id: category,
      minimum:
        how === 'level'
          ? null
          : // Zero is "do not offer": it stays while the field is empty.
            (minimum.amount ?? (item?.minimum === 0 ? 0 : null)),
      pack: how === 'level' ? null : item ? pack.amount || null : now.pack,
      shelf_days: shelf.amount || null,
    }
    const kept = how === 'level' ? null : how
    if (item) {
      update.mutate({
        itemId: item.id,
        data: { ...data, ...(kept === item.unit ? {} : { unit: kept }) },
      })
    } else {
      create.mutate({
        data: {
          ...data,
          unit: kept,
          ...(kept === null ? { level } : { amount: now.amount }),
        },
      })
    }
  }
  const choose = (value: How) => {
    setTouched(true)
    setHow(value)
  }
  const offer = item?.offered_minimum
  return (
    <GuardedSheet
      changed={changed}
      text={s(item ? 'item.unsaved' : 'item.unsavedNew')}
      canSave={valid}
      saving={pending}
      onSave={submit}
      onClose={onClose}
    >
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          event.stopPropagation()
          submit()
        }}
      >
        <DialogTitle>{s(item ? 'item.edit' : 'item.add')}</DialogTitle>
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
            if (error) clearError()
          }}
          onBlur={() => void hint()}
        />
        {/* What has a history is counted one way for good. */}
        {!item || item.history.length === 0 ? (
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
        {item ? null : how === 'level' ? (
          <Levels value={level} onChange={setLevel} />
        ) : (
          <PackageFields input={now} />
        )}
        <CategoryChips
          value={category}
          onChange={(id) => {
            setTouched(true)
            setCategory(id)
          }}
        />
        {how === 'level' ? null : (
          <>
            <Field
              {...minimum.field}
              label={`${s('item.minimum')}, ${s(`unit.names.${unit}`)}`}
              hint={s('item.minimumHint')}
            />
            {offer && minimum.amount === null ? (
              <div className="flex items-center justify-between gap-3">
                <p className="font-medium">
                  {s('item.offer', {
                    amount: amountText(offer, unit, s, language),
                  })}
                  <small className="mt-0.5 block text-sm/5 font-normal text-muted-foreground">
                    {s('item.offerText')}
                  </small>
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => minimum.set(offer)}
                >
                  {s('item.take')}
                </Button>
              </div>
            ) : null}
            {item ? (
              <Field
                {...pack.field}
                label={`${s('item.pack')}, ${s(`unit.names.${unit}`)}`}
                hint={s('item.packHint')}
              />
            ) : null}
          </>
        )}
        <Field
          {...shelf.field}
          inputMode="numeric"
          label={s('item.shelf')}
          hint={s('item.shelfHint')}
        />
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
