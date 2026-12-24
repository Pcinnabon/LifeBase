/** The words for a program and its parts. */
import type { TFunction } from 'i18next'
import type {
  ProgramDocument,
  ProgramSummary,
  ProgramVariant,
  ProgramWorkout,
} from '@/api/generated'

type Texts = TFunction<'workouts'>

/** Whether its workouts take turns: a routine is the same every time. */
export function takesTurns(document: ProgramDocument): boolean {
  return (
    document.workouts.length > 1 ||
    document.workouts.some(
      ({ variants }) => variants.filter(({ short }) => !short).length > 1,
    )
  )
}

/** The same for a program of a list, which comes without its document. */
export function isSummaryInTurn({
  workouts,
  progress,
}: ProgramSummary): boolean {
  return workouts > 1 || progress.total !== null
}

export function letterOf(day: TFunction<'today'>, index: number): string {
  return day('plan.letters').charAt(index)
}

/** "Variants A, B and C", "Variant A"; nothing for a workout with one version. */
function variantsText(
  t: Texts,
  day: TFunction<'today'>,
  variants: readonly ProgramVariant[],
): string | null {
  const count = variants.filter(({ short }) => !short).length
  if (count < 2) return null
  const letters = Array.from({ length: count }, (_, i) => letterOf(day, i))
  return t('document.variants', {
    letters: t('document.and', {
      first: letters.slice(0, -1).join(', '),
      last: letters.at(-1),
    }),
  })
}

function exercisesIn({ stages }: ProgramVariant): number {
  return stages.reduce((sum, { exercises }) => sum + exercises.length, 0)
}

/** "Variants A and B · 9 exercises". */
export function workoutText(
  t: Texts,
  day: TFunction<'today'>,
  { variants }: ProgramWorkout,
): string {
  return [
    variantsText(t, day, variants),
    t('document.exercises', { count: Math.max(...variants.map(exercisesIn)) }),
  ]
    .filter(Boolean)
    .join(' · ')
}

/** "12 workouts" or "No end". */
export function lengthText(t: Texts, total: number | null | undefined): string {
  return total ? t('document.workouts', { count: total }) : t('document.noEnd')
}
