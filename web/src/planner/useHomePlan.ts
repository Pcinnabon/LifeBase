import { useGetPlanDay, type PlanItemResponse } from '@/api/generated'

/** How many of the next things Today shows. */
const SHOWN = 3

/** What Today says about the plan: what comes next and how much is left. A workout is a
 * task of Today already, so only the plan itself names it. */
export function useHomePlan() {
  const query = useGetPlanDay({})
  const {
    timed = [],
    untimed = [],
    done = 0,
    total = 0,
    now,
  } = query.data ?? {}
  const ahead = ({ status, source_section }: PlanItemResponse) =>
    status === 'planned' && source_section !== 'workouts'
  const next = [
    ...timed.filter((item) => ahead(item) && (item.start ?? '') >= (now ?? '')),
    ...untimed.filter(ahead),
  ]
  const left = [...timed, ...untimed].filter(ahead).length
  return { query, next: next.slice(0, SHOWN), left, done, total }
}
