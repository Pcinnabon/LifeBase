import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { checkServer } from '@/api/connection'
import { useOnline } from '@/pwa/online'
import { useTicks } from '@/storage/ticks'
import { useOutbox } from '@/workouts/outbox'
import { BarStrip } from './BarStrip'

/**
 * Being offline is part of the top bar, so it stays in sight while the page scrolls. It
 * says how many workout changes and shopping ticks wait on the device, or what to do on this page.
 */
export function NetworkStrip({
  detail,
  className,
}: {
  detail?: string
  className?: string
}) {
  const { t } = useTranslation()
  const online = useOnline()
  // With a network a tick is sent at once: nothing to tell about.
  const ticks = Object.keys(useTicks()).length
  const waiting = useOutbox().changes.length + (online ? 0 : ticks)
  const [checking, setChecking] = useState(false)
  if (online && waiting === 0) return null
  const refresh = () => {
    setChecking(true)
    void checkServer().finally(() => setChecking(false))
  }
  return (
    <BarStrip
      className={className}
      title={t(online ? 'network.sending' : 'network.offline')}
      text={
        waiting > 0
          ? t('network.waiting', { count: waiting })
          : (detail ?? t('network.reconnect'))
      }
      action={
        waiting > 0
          ? undefined
          : {
              label: t('network.refresh'),
              pending: checking,
              onSelect: refresh,
            }
      }
    />
  )
}
