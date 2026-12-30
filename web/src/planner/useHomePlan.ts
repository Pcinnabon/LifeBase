import { useEffect, useState } from 'react'
import { useGetPlanDay } from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { todayIn } from '@/workouts/format'
import { minutesOf } from './clock'

/** The minute of the member's day, kept current while the page is open. */
function useMinute(): number {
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

/** What Today knows of the plan: what is to do today and what time it is. The plan saved
 * on the device may be of another day, and then there is nothing to say. */
export function useHomePlan() {
  const { timezone } = useCurrentUser()
  const now = useMinute()
  const query = useGetPlanDay({}, { query: { refetchInterval: 5 * 60_000 } })
  const today = todayIn(timezone)
  const items =
    query.data?.day === today
      ? [...query.data.timed, ...query.data.untimed]
      : []
  return { query, items, now, today }
}
