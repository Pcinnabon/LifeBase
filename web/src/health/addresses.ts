import type { WorkoutPlan } from '@/api/generated'
import { health } from '@/sections'

export const HEALTH = health.path

/** The question about the weight before a workout: which one starts after it. */
export const beforeAddress = (
  programId: string,
  { workout_index, variant_index }: WorkoutPlan,
) =>
  `${HEALTH}/before?program=${programId}&workout=${workout_index}&variant=${variant_index}`
