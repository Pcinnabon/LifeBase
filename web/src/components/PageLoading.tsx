import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { checkServer } from '@/api/connection'
import { Button } from '@/components/ui/button'
import { OfflineArt } from '@/illustrations/OfflineArt'
import { useOnline } from '@/pwa/online'
import { Skeleton } from './Skeleton'
import { Summary } from './Summary'

/** A whole page that is loading. Without a network nothing will come, so it says that
 * this page is not on the device; it loads by itself once the network is back. */
export function PageLoading(props: React.ComponentProps<typeof Skeleton>) {
  const { t } = useTranslation()
  const online = useOnline()
  const [checking, setChecking] = useState(false)
  if (online) return <Skeleton {...props} />
  return (
    <Summary
      art={<OfflineArt />}
      title={t('network.offline')}
      text={t('network.notSaved')}
    >
      <Button
        pending={checking}
        onClick={() => {
          setChecking(true)
          void checkServer().finally(() => setChecking(false))
        }}
      >
        {t('common.retry')}
      </Button>
    </Summary>
  )
}
