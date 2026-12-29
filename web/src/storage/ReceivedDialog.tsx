import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useReceiveStorageOrder,
  type StorageOrderResponse,
} from '@/api/generated'
import { RowButton } from '@/components/Block'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { ItemForm } from './ItemForm'
import { useRefreshStorage } from './useRefreshStorage'

/** It has come. The order goes to the archive either way; the question is whether the
 * thing is kept in the storage and watched, like a mouthwash, or not, like a chair. */
export function ReceivedDialog({
  order,
  onClose,
}: {
  order: StorageOrderResponse
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const refresh = useRefreshStorage()
  const [toStock, setToStock] = useState(false)
  const receive = useReceiveStorageOrder({
    mutation: {
      onSuccess: () => {
        onClose()
        return refresh()
      },
    },
  })
  if (toStock) return <ItemForm order={order} onClose={onClose} />
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogTitle>{s('orders.takeIn', { name: order.name })}</DialogTitle>
        <DialogDescription>{s('orders.takeInText')}</DialogDescription>
        {receive.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, receive.error)}
          </p>
        ) : null}
        <div className="divide-y divide-(--outline-variant)">
          <RowButton
            title={s('orders.keep')}
            detail={s(order.item ? 'orders.keepKnown' : 'orders.keepNew')}
            disabled={receive.isPending}
            onClick={() => setToStock(true)}
          />
          <RowButton
            title={s('orders.dontKeep')}
            detail={s('orders.dontKeepText')}
            disabled={receive.isPending}
            onClick={() => receive.mutate({ orderId: order.id, data: {} })}
          />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" disabled={receive.isPending}>
              {t('common.cancel')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
