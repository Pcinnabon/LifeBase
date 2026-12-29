import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { finishShopping } from '@/api/generated'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { sendTicks } from './ticks'
import { useRefreshStorage } from './useRefreshStorage'
import { ReceiptLink } from './WithOverview'

/** What to do with what is in the cart. A receipt fills the storage and closes the list
 * by itself. */
export function CartActions({ onFinished }: { onFinished?: () => void }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const queryClient = useQueryClient()
  const refresh = useRefreshStorage()
  const finish = useMutation({
    mutationFn: async () => {
      // The server puts away what it knows to be ticked.
      await sendTicks(queryClient)
      return finishShopping()
    },
    onSuccess: ({ added }) => {
      showToast({
        text: s('shopping.finished', { count: added }),
        section: 'storage',
      })
      onFinished?.()
      return refresh()
    },
  })
  return (
    <>
      {finish.error ? (
        <p role="alert" className="w-full text-sm text-destructive">
          {errorMessage(t, finish.error)}
        </p>
      ) : null}
      {online ? <ReceiptLink /> : null}
      <Button
        variant="secondary"
        disabled={!online}
        pending={finish.isPending}
        onClick={() => finish.mutate()}
      >
        {s('shopping.finish')}
      </Button>
    </>
  )
}
