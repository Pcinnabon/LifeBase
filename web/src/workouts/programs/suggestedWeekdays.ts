import { WEEKDAYS } from '../format'

/** Evenly spread days for this many workouts a week, to start from. */
export function suggestedWeekdays(perWeek: number | null | undefined) {
  const spread: Record<number, number[]> = {
    1: [1],
    2: [2, 4],
    3: [1, 3, 5],
    4: [1, 2, 4, 5],
    5: [1, 2, 3, 4, 5],
    6: [1, 2, 3, 4, 5, 6],
    7: [...WEEKDAYS],
  }
  return spread[perWeek ?? 0] ?? []
}
