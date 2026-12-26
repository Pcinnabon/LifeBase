import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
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
import { amountText } from './amounts'
import { useAmountInput } from './useAmountInput'
import { useRefreshStorage } from './useRefreshStorage'

/** The minimum of an item. The field holds what the history suggests, selected, so that
 * the first digit replaces it. */
export function MinimumSheet({
  item,
  unit,
  offer,
  onClose,
}: {
  item: StockItemResponse
  unit: StockUnit
  offer: number
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const minimum = useAmountInput(unit, offer)
  const update = useUpdateStockItem({
    mutation: {
      onSuccess: () => {
        onClose()
        return refresh()
      },
    },
  })
  const { amount } = minimum
  const disabled = !online || update.isPending
  const save = (value: number) =>
    update.mutate({ itemId: item.id, data: { minimum: value } })
  const submit = () => {
    if (amount !== null && !disabled) save(amount)
  }
  return (
    <GuardedSheet
      changed={minimum.changed}
      text={s('minimum.unsaved')}
      canSave={amount !== null}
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
        <DialogTitle>{s('minimum.title', { name: item.name })}</DialogTitle>
        <p className="text-muted-foreground">
          {s('home.offer', {
            amount: amountText(offer, unit, s, i18n.language),
          })}
        </p>
        {update.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, update.error)}
          </p>
        ) : null}
        <Field
          {...minimum.field}
          label={`${s('item.minimum')}, ${s(`unit.names.${unit}`)}`}
          hint={s('item.minimumHint')}
          onFocus={({ target }) => target.select()}
        />
        <DialogFooter>
          <Button
            type="submit"
            pending={update.isPending}
            disabled={!online || amount === null}
          >
            {t('common.save')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={disabled}
            // Zero: do not offer it again.
            onClick={() => save(0)}
          >
            {s('minimum.none')}
          </Button>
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
