import { useRefresh } from '@/api/refresh'

const WORKOUT_PATHS = [
  '/api/v1/programs',
  '/api/v1/workouts',
  '/api/v1/sessions',
  '/api/v1/stats/workouts',
  // A workout is an item of the plan of its day.
  '/api/v1/plan',
]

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
