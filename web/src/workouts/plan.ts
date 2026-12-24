/** The words for a planned or logged workout: its title and what it is made of. */
import type { TFunction } from 'i18next'
import type { PlanStage, TodayProgram, WorkoutPlan } from '@/api/generated'

/** A program whose workouts take turns or end; a routine is the same every time. */
export function isInTurn({ choices, progress }: TodayProgram): boolean {
  return (
    progress.total !== null || choices.filter(({ short }) => !short).length > 1
  )
}

type Titled = Pick<WorkoutPlan, 'workout_name' | 'letter_index'> & {
  short?: boolean
}

/** "Upper body A", "Morning routine (short)": a letter only when variants take turns. */
export function workoutTitle(t: TFunction<'today'>, workout: Titled): string {
  const { workout_name: name, letter_index: letter, short } = workout
  if (short) return t('plan.shortOf', { name })
  return letter === null ? name : `${name} ${t('plan.letters').charAt(letter)}`
}

/** The workout of its program: nothing to say when it is the only one and carries the
 * program's name. */
export function workoutOf(
  t: TFunction<'today'>,
  program: string,
  workout: Titled,
): string | null {
  if (workout.short && workout.workout_name === program) return t('plan.short')
  const title = workoutTitle(t, workout)
  return title === program ? null : title
}

export function countExercises(stages: readonly PlanStage[]): number {
  return stages.reduce((sum, { exercises }) => sum + exercises.length, 0)
}

/** The sets that decide whether the workout counts. */
export function countSets(stages: readonly PlanStage[]): number {
  return stages
    .filter(({ required }) => required)
    .flatMap(({ exercises }) => exercises)
    .reduce((sum, { sets }) => sum + sets.length, 0)
}

/** How many of the sets make a workout count: 70%, as the API counts. */
export function neededSets(total: number): number {
  return Math.ceil((total * 7) / 10)
}

export function counts(done: number, total: number): boolean {
  return total > 0 && done >= neededSets(total)
}

/** The full workout whose turn it is and the short version, if there is one. */
export function versionsOf(item: TodayProgram) {
  const [full] = item.choices
  const short = item.choices.find(
    (plan) => plan.short && plan.workout_index === full.workout_index,
  )
  return { full, short }
}

/** Whether a computer shows the exercises of a stage in two columns: only of the main
 * part, and only when they make more than one block. */
export function inColumns({ required, exercises }: PlanStage): boolean {
  return (
    required !== false &&
    exercises.length > 1 &&
    exercises.some(({ sets }) => sets.length > 1)
  )
}
