/** What still keeps a draft from being saved, checked as the member works. */
import type { TFunction } from 'i18next'
import { MAX_TOTAL } from '../limits'
import type { ExerciseDraft, LoadDraft, ProgramDraft } from './draft'
import { isLoadValid, loadText } from './loadText'

function isDone(load: LoadDraft): boolean {
  const { sets } = load
  return (
    sets.length > 0 &&
    isLoadValid(loadText(load)) &&
    // Every set has repetitions, a time or goes to failure, and the first two never mix.
    sets.every(
      ({ reps, duration_seconds: seconds, to_failure }) =>
        reps || seconds || to_failure,
    ) &&
    !(
      sets.some(({ reps }) => reps) &&
      sets.some(({ duration_seconds: seconds }) => seconds)
    )
  )
}

/** Whether the load of an exercise can be saved as it is. */
export function isExerciseDone(exercise: ExerciseDraft): boolean {
  return (
    exercise.name !== '' &&
    isDone(exercise) &&
    (!exercise.short || isDone(exercise.short))
  )
}

export function isTotalValid(total: string): boolean {
  const text = total.trim()
  if (text === '') return true
  return /^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= MAX_TOTAL
}

/** The first problem of the draft in words, or null when it can be saved. */
export function problemOf(
  t: TFunction<'workouts'>,
  draft: ProgramDraft,
): string | null {
  if (!draft.name.trim()) return t('problem.name')
  if (!isTotalValid(draft.total)) return t('problem.total')
  const single = draft.workouts.length === 1
  for (const { name, variants } of draft.workouts) {
    if (!single && !name.trim()) return t('problem.workoutName')
    for (const { stages } of variants) {
      for (const stage of stages) {
        if (stage.exercises.length === 0) {
          return single && stages.length === 1
            ? t('problem.emptyOne')
            : t('problem.empty', { name: stage.name || name })
        }
        if (stages.length > 1 && !stage.name.trim()) {
          return t('problem.stageName')
        }
        for (const exercise of stage.exercises) {
          if (!exercise.name) return t('problem.exerciseName')
          if (!isExerciseDone(exercise)) {
            return t('problem.exercise', { name: exercise.name })
          }
        }
      }
      if (stages.length === 0) return t('problem.emptyOne')
      if (!stages.some(({ required }) => required)) {
        return t('problem.required', { name: name || draft.name })
      }
    }
  }
  return null
}
