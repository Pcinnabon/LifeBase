import { useQueryClient } from '@tanstack/react-query'

const WORKOUT_PATHS = [
  '/api/v1/programs',
  '/api/v1/workouts',
  '/api/v1/sessions',
  '/api/v1/stats/workouts',
]

function useRefresh(prefixes: string[]) {
  const queryClient = useQueryClient()
  return () =>
    queryClient.invalidateQueries({
      predicate: ({ queryKey }) =>
        typeof queryKey[0] === 'string' &&
        prefixes.some((prefix) => String(queryKey[0]).startsWith(prefix)),
    })
}

/** Refetches everything cached about programs (lists and single programs). */
export function useRefreshPrograms() {
  return useRefresh(['/api/v1/programs', '/api/v1/stats/workouts'])
}

/**
 * Refetches programs, the day and logged workouts: a workout moves the plan, so
 * positions and coming workouts change with it.
 */
export function useRefreshWorkouts() {
  return useRefresh(WORKOUT_PATHS)
}

/** Refetches body weights, their summary and the goal after a change. */
export function useRefreshWeights() {
  return useRefresh([
    '/api/v1/body-weights',
    '/api/v1/body-weight-goal',
    '/api/v1/stats/body-weight',
  ])
}
