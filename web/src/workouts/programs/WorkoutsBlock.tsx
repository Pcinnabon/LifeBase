import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ComingWorkout, ProgramDocument } from '@/api/generated'
import { Block, RowButton } from '@/components/Block'
import { dayMonthText } from '../format'
import { LookSheet } from './LookSheet'
import { letterOf, takesTurns, workoutText } from './words'

/**
 * What a program is made of. Workouts that take turns are listed with the day each of
 * them comes next; a routine shows its full and short versions.
 */
export function WorkoutsBlock({
  document,
  coming = [],
  minutes,
}: {
  document: ProgramDocument
  coming?: readonly ComingWorkout[]
  /** About how long each variant takes; not known before the program is saved. */
  minutes?: readonly (readonly number[])[]
}) {
  const { t, i18n } = useTranslation('workouts')
  const { t: day } = useTranslation('today')
  const [shown, setShown] = useState<{
    workout: number
    variant: number
    title?: string
  } | null>(null)
  const inTurn = takesTurns(document)
  const next = (workout: number) =>
    coming.find(({ workout_index }) => workout_index === workout)
  const rows = inTurn
    ? document.workouts
        .map((workout, index) => ({ workout, index, comes: next(index) }))
        .toSorted((a, b) =>
          (a.comes?.date ?? '').localeCompare(b.comes?.date ?? ''),
        )
        .map(({ workout, index, comes }) => ({
          key: String(index),
          title: workout.name,
          detail: comes
            ? [
                dayMonthText(comes.date, i18n.language),
                comes.letter_index === null
                  ? null
                  : t('document.variant', {
                      letter: letterOf(day, comes.letter_index),
                    }),
              ]
                .filter(Boolean)
                .join(' · ')
            : workoutText(t, day, workout),
          open: () =>
            setShown({ workout: index, variant: comes?.variant_index ?? 0 }),
        }))
    : document.workouts[0].variants
        .map((variant, index) => ({ variant, index }))
        .toSorted(
          (a, b) => Number(!!a.variant.short) - Number(!!b.variant.short),
        )
        .map(({ variant, index }) => {
          const time = minutes?.[0]?.[index]
          const title =
            time === undefined
              ? t(variant.short ? 'document.shortName' : 'document.fullName')
              : t(variant.short ? 'document.short' : 'document.full', {
                  count: time,
                })
          return {
            key: String(index),
            title,
            detail: workoutText(t, day, { name: '', variants: [variant] }),
            open: () =>
              setShown({ workout: 0, variant: index, title: document.name }),
          }
        })
  return (
    <>
      <Block rows title={t(inTurn ? 'document.inTurn' : 'document.inside')}>
        {rows.map(({ key, title, detail, open }) => (
          <RowButton
            key={key}
            title={title}
            detail={detail}
            aria-haspopup="dialog"
            onClick={open}
          />
        ))}
      </Block>
      {shown ? (
        <LookSheet
          workout={document.workouts[shown.workout]}
          variant={shown.variant}
          title={shown.title}
          onClose={() => setShown(null)}
        />
      ) : null}
    </>
  )
}
