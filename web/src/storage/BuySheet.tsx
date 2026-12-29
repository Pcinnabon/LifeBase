import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useUpdateStockItem,
  type StockItemResponse,
  type StockUnit,
} from '@/api/generated'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { packOf } from './amounts'
import { EnoughFields } from './EnoughFields'
import { useEnoughInput } from './useEnoughInput'
import { useRefreshStorage } from './useRefreshStorage'

/** How much of an item is enough and with how much left to buy it. Both are the member's
 * own numbers; the minimum only starts with a hint. */
export function BuySheet({
  item,
  unit,
  onClose,
}: {
  item: StockItemResponse
  unit: StockUnit
  onClose: () => void
}) {
  const { t } = useTranslation()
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
  // Cartons are counted, not poured together.
  const pack = packOf(item, item.enough, item.minimum)
  const input = useEnoughInput(unit, pack, item)
  const disabled = !online || update.isPending
  const submit = () => {
    if (!input.ok || disabled) return
    update.mutate({
      itemId: item.id,
      data: { enough: input.total, minimum: input.least },
    })
  }
  return (
    <GuardedSheet
      changed={input.changed}
      text={s('buy.unsaved')}
      canSave={input.ok}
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
        <EnoughFields
          input={input}
          unit={unit}
          pack={pack}
          byOrder={item.by_order}
        />
        <DialogFooter>
          <Button
            type="submit"
            pending={update.isPending}
            disabled={!online || !input.ok}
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
