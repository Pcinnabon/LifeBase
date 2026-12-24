import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser, useSaveProfile } from '@/auth/session'
import { Banner } from '@/components/Banner'
import { showToast } from '@/components/toastStore'
import { errorMessage } from '@/i18n/errors'
import {
  browserTimeZone,
  dismissedTimeZone,
  dismissTimeZone,
  timeZoneLabel,
} from './timeZones'

/**
 * Asks when the device is in another time zone than the profile. It is never changed
 * silently: the member may be travelling, and moving "today" would move workouts to
 * another day. Closing it is remembered for that zone of the device, so the banner does
 * not come back every visit.
 */
export function TimeZoneBanner() {
  const { t, i18n } = useTranslation()
  const { timezone: profile } = useCurrentUser()
  const save = useSaveProfile()
  const device = browserTimeZone()
  const [dismissed, setDismissed] = useState(() =>
    dismissedTimeZone(globalThis.localStorage),
  )
  if (!profile || !device || device === profile || dismissed === device) {
    return null
  }
  return (
    <Banner
      action={{
        label: t('timezone.switch'),
        pending: save.isPending,
        onSelect: () =>
          save.mutate(
            { data: { timezone: device } },
            {
              onSuccess: () => showToast({ text: t('timezone.changed') }),
            },
          ),
      }}
      error={save.error ? errorMessage(t, save.error) : undefined}
      onClose={() => {
        dismissTimeZone(globalThis.localStorage, device)
        setDismissed(device)
      }}
    >
      {t('timezone.prompt', {
        device: timeZoneLabel(i18n.language, device),
        profile: timeZoneLabel(i18n.language, profile),
      })}
    </Banner>
  )
}
