import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useOnline } from '@/pwa/online'
import { ReceiptLink } from './WithOverview'

/** What to do with what is in the cart. A receipt fills the storage and closes the list
 * by itself; without one the member says what was bought (CartSheet). */
export function CartActions({ onPutAway }: { onPutAway: () => void }) {
  const { t } = useTranslation('storage')
  const online = useOnline()
  return (
    <>
      {online ? <ReceiptLink /> : null}
      <Button
        variant="secondary"
        disabled={!online}
        aria-haspopup="dialog"
        onClick={onPutAway}
      >
        {t('shopping.finish')}
      </Button>
    </>
  )
}
