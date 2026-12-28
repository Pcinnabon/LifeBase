import { keepPreviousData } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useCountStockMinimum,
  useUpdateStockItem,
  type StockItemResponse,
  type StockUnit,
} from '@/api/generated'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { amountText, packOf } from './amounts'
import { useAmountInput } from './useAmountInput'
import { useRefreshStorage } from './useRefreshStorage'

/** How much of an item is enough and with how much left to buy it. The minimum is counted
 * until the member types their own; an emptied field, or the button, counts it again. */
export function BuySheet({
  item,
  unit,
  onClose,
}: {
  item: StockItemResponse
  unit: StockUnit
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const update = useUpdateStockItem({
    mutation: {
      onSuccess: () => {
        onClose()
        return refresh()
      },
    },
  })
  const isWatched = item.buy_at !== null
  const startsOwn = isWatched && item.minimum !== null
  const [isOwn, setOwn] = useState(startsOwn)
  // Cartons are counted, not poured together.
  const pack = packOf(item, item.enough, item.minimum)
  const inFields = (amount: number | null) =>
    amount === null ? null : amount / (pack ?? 1)
  const typedUnit = pack ? 'pcs' : unit
  const enough = useAmountInput(typedUnit, inFields(item.enough) || null)
  const own = useAmountInput(
    typedUnit,
    startsOwn ? inFields(item.minimum) : null,
  )
  const total = enough.amount && enough.amount * (pack ?? 1)
  const counted = useCountStockMinimum(
    item.id,
    { enough: total },
    { query: { placeholderData: keepPreviousData, enabled: enough.ok } },
  )
  const { amount: automatic = null, by = null } = counted.data ?? {}
  const minimum = own.amount === null ? null : own.amount * (pack ?? 1)
  const isOver = isOwn && !!total && minimum !== null && minimum >= total
  const valid = enough.ok && (!isOwn || (minimum !== null && !isOver))
  const disabled = !online || update.isPending
  const count = () => {
    setOwn(false)
    own.set(null)
  }
  const submit = () => {
    if (!valid || disabled) return
    update.mutate({
      itemId: item.id,
      data: { enough: total || null, minimum: isOwn ? minimum : null },
    })
  }
  const unitName = s(`unit.names.${typedUnit}`)
  const text = (amount: number) => amountText(amount, unit, s, i18n.language)
  const { field } = own
  return (
    <GuardedSheet
      changed={enough.changed || isOwn !== startsOwn || (isOwn && own.changed)}
      text={s('buy.unsaved')}
      canSave={valid}
      saving={update.isPending}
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
        <DialogTitle>{s('buy.title', { name: item.name })}</DialogTitle>
        {update.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, update.error)}
          </p>
        ) : null}
        <Field
          {...enough.field}
          label={`${s('buy.enough')}, ${unitName}`}
          hint={
            pack && total
              ? s('buy.packs', { size: text(pack), total: text(total) })
              : s('buy.enoughHint')
          }
          onFocus={({ target }) => target.select()}
        />
        <div className="grid justify-items-start gap-1">
          <Field
            {...field}
            className="w-full"
            value={isOwn ? field.value : String(inFields(automatic) ?? '')}
            error={isOver ? s('buy.over') : isOwn ? field.error : undefined}
            label={`${s('buy.minimum')}, ${unitName}`}
            hint={
              isOwn
                ? s('buy.own')
                : by && by !== 'hand'
                  ? s(`buy.by.${by}`)
                  : s(
                      item.by_order
                        ? 'buy.orderMinimumHint'
                        : 'buy.minimumHint',
                    )
            }
            onChange={(event) => {
              setOwn(true)
              field.onChange(event)
            }}
            onBlur={() => {
              if (isOwn && field.value.trim() === '') count()
              else field.onBlur()
            }}
            onFocus={({ target }) => target.select()}
          />
          {isOwn ? (
            <Button type="button" variant="secondary" size="sm" onClick={count}>
              {s('buy.count')}
            </Button>
          ) : null}
        </div>
        <DialogFooter>
          <Button
            type="submit"
            pending={update.isPending}
            disabled={!online || !valid}
          >
            {t('common.save')}
          </Button>
          {isWatched ? (
            <Button
              type="button"
              variant="secondary"
              disabled={disabled}
              onClick={() =>
                // A zero without enough: not watched.
                update.mutate({
                  itemId: item.id,
                  data: { enough: null, minimum: 0 },
                })
              }
            >
              {s('buy.never')}
            </Button>
          ) : null}
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={update.isPending}>
              {t('common.cancel')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </form>
    </GuardedSheet>
  )
}
