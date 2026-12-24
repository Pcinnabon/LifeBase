/**
 * Fields the API still answers for a website of an earlier release that is open in a
 * browser. No page reads them any more: they go away together with the API's own.
 */
import type {
  PlannedWorkout,
  ProgramResponse,
  TodayProgram,
  WorkoutSessionResponse,
} from '@/api/generated'

const planned: PlannedWorkout = {
  sequence: 0,
  week: 1,
  workout_in_week: 1,
  phase_index: 0,
  phase_name: '',
  day_type_index: 0,
  day_type_name: '',
  variant_index: 0,
  variant_name: '',
  phase_note: '',
  focus: '',
  warmup: [],
  exercises: [],
}

export const OLD_TODAY: Pick<
  TodayProgram,
  'kind' | 'next_workout' | 'has_short_version' | 'short_workout'
> = {
  kind: 'program',
  next_workout: planned,
  has_short_version: false,
  short_workout: null,
}

export const OLD_SESSION: Pick<
  WorkoutSessionResponse,
  'kind' | 'planned' | 'warmup_done' | 'sets'
> = { kind: 'program', planned, warmup_done: [], sets: [] }

export const OLD_PROGRAM: Pick<
  ProgramResponse,
  'kind' | 'definition' | 'position' | 'upcoming'
> = {
  kind: 'program',
  definition: {
    format: 'lifebase.program',
    version: 1,
    name: '',
    workouts_per_week: 3,
    phases: [],
    day_types: [],
  },
  position: null,
  upcoming: [],
}
