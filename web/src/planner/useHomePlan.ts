import { useGetPlanDay } from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { todayIn } from '@/workouts/format'
import { useMinute } from './useMinute'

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
