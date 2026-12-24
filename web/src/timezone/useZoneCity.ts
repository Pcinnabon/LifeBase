import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

/** Names a time zone by its city: "Europe/Berlin" is Berlin. Cities without a
 * translation keep the name from the zone. */
export function useZoneCity(): (zone: string) => string {
  const { t } = useTranslation('member')
  return useCallback(
    (zone) => {
      const names: Record<string, string> = t('cities', { returnObjects: true })
      const key = zone.split('/').at(-1) ?? zone
      return names[key] ?? key.replaceAll('_', ' ')
    },
    [t],
  )
}
