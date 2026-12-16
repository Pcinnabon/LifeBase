import { WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useOnline } from './online'

/** Shown without a network: the page shows the data loaded last and changes fail with
 * "no connection" until the network is back. */
export function OfflineNotice() {
  const { t } = useTranslation()
  const online = useOnline()
  if (online) return null
  return (
    <p
      role="status"
      className="mb-4 flex items-center gap-2 rounded-lg border bg-muted px-3 py-2 text-sm text-muted-foreground"
    >
      <WifiOff className="size-4 shrink-0" />
      {t('pwa.offline')}
    </p>
  )
}
