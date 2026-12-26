import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useChangeStockItem,
  type MealCooked,
  type StockLevel,
} from '@/api/generated'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { amountText } from './amounts'
import { Levels } from './ItemForm'
import { useRefreshStorage } from './useRefreshStorage'

/** What went out of the storage, and a question about what nobody measures. */
export function CookedSheet({
  result: { meal, taken, asked },
  onClose,
}: {
  result: MealCooked
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const [said, setSaid] = useState<Record<string, StockLevel>>({})
  const change = useChangeStockItem({ mutation: { onSuccess: refresh } })
  const list = taken
    .map(
      ({ name, amount, unit }) =>
        `${name} ${amountText(amount, unit, s, i18n.language)}`,
    )
    .join(', ')
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent sheet showCloseButton aria-describedby={undefined}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <DialogTitle className="pr-10">{meal.name}</DialogTitle>
          <p role="status">
            {taken.length > 0
              ? s('menu.taken', { list })
              : s('menu.takenNothing')}
          </p>
          {asked.length > 0 ? (
            <section className="grid gap-3">
              <h3 className="text-base font-bold">{s('menu.asked')}</h3>
              <p className="text-sm/5 text-muted-foreground">
                {s('menu.askedText')}
              </p>
              {asked.map(({ item_id: itemId, name }) => (
                <div key={itemId} className="grid gap-1">
                  <p className="font-medium">{name}</p>
                  <Levels
                    label={name}
                    value={said[itemId]}
                    disabled={!online || change.isPending}
                    onChange={(level) => {
                      setSaid({ ...said, [itemId]: level })
                      change.mutate({ itemId, data: { kind: 'set', level } })
                    }}
                  />
                </div>
              ))}
            </section>
          ) : null}
          {change.error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(t, change.error)}
            </p>
          ) : null}
          <DialogFooter>
            <Button onClick={onClose}>{s('menu.close')}</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
