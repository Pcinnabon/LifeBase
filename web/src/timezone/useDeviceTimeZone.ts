import { useEffect, useRef } from 'react'
import { useCurrentUser, useSaveProfile } from '@/auth/session'
import { browserTimeZone } from './timeZones'

/**
 * An empty time zone in the profile gets the device's one silently (the first visit, or an
 * account made before time zones existed). A different one is never replaced silently: see
 * TimeZoneBanner.
 */
export function useDeviceTimeZone(): void {
  const { timezone } = useCurrentUser()
  const { mutate } = useSaveProfile()
  const filled = useRef(false)
  useEffect(() => {
    const device = browserTimeZone()
    if (timezone === null && device && !filled.current) {
      // Once per visit: if the backend refuses the name, this does not loop.
      filled.current = true
      mutate({ data: { timezone: device } })
    }
  }, [timezone, mutate])
}
