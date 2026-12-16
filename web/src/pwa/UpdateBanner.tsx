import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { changesWaiting } from '@/workouts/outbox'
import { isAppStarting } from './appStart'
import { useAppUpdateHeld } from './hold'
import { useAppUpdate } from './register'

/** Offers a downloaded new version of the website. Without a tap the new version
 * starts the next time the app is launched. Hidden while a page holds the update.
 * A version found right after the app starts, before the member tapped anything, with
 * nothing holding it and no workout changes waiting to be sent, is applied at once. */
export function UpdateBanner() {
  const { t } = useTranslation()
  const { available, apply } = useAppUpdate()
  const held = useAppUpdateHeld()
  const [later, setLater] = useState(false)
  const [applying, setApplying] = useState(false)

  useEffect(() => {
    if (!available || held || !isAppStarting()) return undefined
    let cancelled = false
    void changesWaiting().then((waiting) => {
      if (cancelled || waiting || !isAppStarting()) return
      setApplying(true)
      apply()
    })
    return () => {
      cancelled = true
    }
  }, [available, held, apply])

  if (!available || held || later || applying) return null
  return (
    <section
      role="status"
      aria-label={t('pwa.updateLabel')}
      className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-lg border bg-background p-3 shadow-lg md:bottom-4"
    >
      <RefreshCw className="size-5 shrink-0 text-muted-foreground" />
      <p className="flex-1 text-sm">{t('pwa.updateText')}</p>
      <Button size="sm" onClick={apply}>
        {t('pwa.reload')}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setLater(true)}>
        {t('pwa.later')}
      </Button>
    </section>
  )
}
