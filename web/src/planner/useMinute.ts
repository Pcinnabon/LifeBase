import { useEffect, useState } from 'react'
import { useCurrentUser } from '@/auth/session'
import { minutesOf } from './clock'

/** The minute of the member's day, kept current while the page is open. */
export function useMinute(): number {
  const { timezone } = useCurrentUser()
  const read = () =>
    minutesOf(
      new Date().toLocaleTimeString('en-GB', {
        timeZone: timezone ?? 'UTC',
        hour: '2-digit',
        minute: '2-digit',
      }),
    )
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => tick((count) => count + 1), 20_000)
    return () => clearInterval(timer)
  }, [])
  return read()
}
