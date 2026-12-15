import type { TFunction } from 'i18next'
import type { UpcomingWorkout } from '@/api/generated'

/** A workout's place in its program (planned and coming workouts both have it). */
export type PlanPlace = Omit<UpcomingWorkout, 'date'>

/** "Day A · Classic": the day type and its variant (once when they are named alike). */
export function workoutTitle(place: PlanPlace): string {
  return place.variant_name === place.day_type_name
    ? place.day_type_name
    : `${place.day_type_name} · ${place.variant_name}`
}

/** "Week 2, workout 1 · Building": where a workout stands in its program. */
export function placeText(t: TFunction, place: PlanPlace): string {
  return t('workouts.place', {
    week: place.week,
    number: place.workout_in_week,
    phase: place.phase_name,
  })
}

/** A workout counts when at least this share of its sets is done (as the API counts). */
export const COUNTED_SHARE = 0.7

/** True when this many done sets make the workout count. */
export function counts(done: number, total: number): boolean {
  return total > 0 && done >= Math.ceil(total * COUNTED_SHARE - 1e-9)
}

/** "Full version" or "Short version" of a practice day. */
export function versionText(t: TFunction, variantIndex: number): string {
  return variantIndex === 0
    ? t('workouts.practice.full')
    : t('workouts.practice.short')
}
