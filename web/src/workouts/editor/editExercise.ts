/** Changes one exercise of a document in its place, from the open workout. */
import type { ProgramDocument, ProgramExercise } from '@/api/generated'

export interface ExercisePlace {
  workout: number
  variant: number
  stage: number
  exercise: number
}

/** The exercise of the program a workout was planned from; null when the program was
 * changed since and another one stands there now. */
export function exerciseAt(
  document: ProgramDocument,
  place: ExercisePlace,
  name: string,
): ProgramExercise | null {
  const found =
    document.workouts[place.workout]?.variants[place.variant]?.stages[
      place.stage
    ]?.exercises[place.exercise]
  return found?.name === name ? found : null
}

function isSame(a: ProgramExercise, b: ProgramExercise): boolean {
  return (
    a.name === b.name &&
    (a.hint ?? '') === (b.hint ?? '') &&
    (a.description ?? '') === (b.description ?? '')
  )
}

/**
 * The document with the exercise replaced. The same exercise of the short version (or of
 * the full one) keeps its own load and takes the new words, so the editor still shows
 * both as one list.
 */
export function replaceExercise(
  document: ProgramDocument,
  place: ExercisePlace,
  next: ProgramExercise,
): ProgramDocument {
  const variants = document.workouts[place.workout].variants
  const changed = variants[place.variant]
  const before = changed.stages[place.stage].exercises[place.exercise]
  const { name, hint, description } = next
  return {
    ...document,
    workouts: document.workouts.map((workout, w) =>
      w !== place.workout
        ? workout
        : {
            ...workout,
            variants: variants.map((variant, v) => {
              const here = v === place.variant
              if (!here && !variant.short && !changed.short) return variant
              return {
                ...variant,
                stages: variant.stages.map((stage, s) => ({
                  ...stage,
                  exercises: stage.exercises.map((exercise, e) => {
                    if (here) {
                      return s === place.stage && e === place.exercise
                        ? next
                        : exercise
                    }
                    return isSame(exercise, before)
                      ? { ...exercise, name, hint, description }
                      : exercise
                  }),
                })),
              }
            }),
          },
    ),
  }
}
