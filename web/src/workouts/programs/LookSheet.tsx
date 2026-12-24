import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProgramWorkout } from '@/api/generated'
import { Row } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { expandSets } from '../editor/draft'
import { lineText } from '../load'
import { letterOf } from './words'

/** What a workout is made of, without opening the editor: every variant with its stages. */
export function LookSheet({
  workout,
  title = workout.name,
  variant: first = 0,
  onClose,
}: {
  workout: ProgramWorkout
  title?: string
  /** The variant shown first. */
  variant?: number
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('workouts')
  const { t: day } = useTranslation('today')
  const [index, setIndex] = useState(first)
  const { variants } = workout
  const label = (place: number) => {
    if (variants[place].short) return s('document.shortName')
    const regular = variants.filter(({ short }) => !short)
    if (regular.length === 1) return s('document.fullName')
    const letter = letterOf(day, regular.indexOf(variants[place]))
    return variants.length > 3 ? letter : s('document.variant', { letter })
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent sheet aria-describedby={undefined}>
        <DialogTitle>{title}</DialogTitle>
        {variants.length > 1 ? (
          <Choices
            label={s('session.version')}
            options={variants.map((_, place) => ({
              value: String(place),
              label: label(place),
            }))}
            value={String(index)}
            onChange={(value) => setIndex(Number(value))}
          />
        ) : null}
        {variants[index].stages.map((stage, place) => (
          <section key={place}>
            {stage.name ? (
              <h3 className="pb-1 text-base/5 font-bold">{stage.name}</h3>
            ) : null}
            <div className="divide-y divide-(--outline-variant)">
              {stage.exercises.map((exercise, number) => (
                <Row
                  key={number}
                  title={exercise.name}
                  value={lineText(s, i18n.language, expandSets(exercise.sets))}
                />
              ))}
            </div>
          </section>
        ))}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">{t('common.close')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
