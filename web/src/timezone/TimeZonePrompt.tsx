import { Globe } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser, useSaveProfile } from '@/auth/session'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import {
  browserTimeZone,
  dismissedTimeZone,
  dismissTimeZone,
  timeZoneLabel,
} from './timeZones'

/**
 * Keeps the profile's time zone in step with the device. An empty profile gets the
 * device's zone silently (first visit, or accounts made before time zones existed).
 * A different one is never replaced silently: the member may be travelling, and
 * moving "today" would move workouts to another day. A banner asks instead; "Not now"
 * is remembered for that device zone, so the banner does not come back every visit.
 */
export function TimeZonePrompt() {
  const { t, i18n } = useTranslation()
  const user = useCurrentUser()
  const save = useSaveProfile()
  const device = browserTimeZone()
  const [dismissed, setDismissed] = useState(() =>
    dismissedTimeZone(globalThis.localStorage),
  )
  const filled = useRef(false)

  const profileZone = user.timezone
  const { mutate } = save
  useEffect(() => {
    if (profileZone === null && device && !filled.current) {
      // Once per visit: if the backend refuses the name, the banner does not loop.
      filled.current = true
      mutate({ data: { timezone: device } })
    }
  }, [profileZone, device, mutate])

  if (
    !profileZone ||
    !device ||
    device === profileZone ||
    dismissed === device
  ) {
    return null
  }

  const notNow = () => {
    dismissTimeZone(globalThis.localStorage, device)
    setDismissed(device)
  }
  return (
    <section
      aria-label={t('timezone.promptLabel')}
      className="mb-6 flex flex-col gap-3 rounded-lg border bg-muted/40 p-4 sm:flex-row sm:items-center"
    >
      <Globe className="hidden size-5 shrink-0 text-muted-foreground sm:block" />
      <div className="flex-1 space-y-1 text-sm">
        <p>
          {t('timezone.prompt', {
            device: timeZoneLabel(i18n.language, device),
            profile: timeZoneLabel(i18n.language, profileZone),
          })}
        </p>
        {save.error ? (
          <p role="alert" className="text-destructive">
            {errorMessage(t, save.error)}
          </p>
        ) : null}
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={save.isPending}
          onClick={() => save.mutate({ data: { timezone: device } })}
        >
          {t('timezone.switch')}
        </Button>
        <Button size="sm" variant="secondary" onClick={notNow}>
          {t('timezone.notNow')}
        </Button>
      </div>
    </section>
  )
}
