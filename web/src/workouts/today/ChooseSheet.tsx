import { useTranslation } from 'react-i18next'
import type { TodayProgram } from '@/api/generated'
import { RowButton } from '@/components/Block'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { countExercises, workoutTitle } from '../plan'
import type { useBegin } from '../useBegin'

/** Any workout of the program instead of the one whose turn it is. A tap starts it. */
export function ChooseSheet({
  item,
  start,
  begin,
  open,
  onOpenChange,
}: {
  item: TodayProgram
  open: boolean
  onOpenChange: (open: boolean) => void
} & ReturnType<typeof useBegin>) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const { t: day } = useTranslation('today')
  const turns = item.choices.filter(({ short }) => !short).length > 1
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        sheet
        {...(turns ? {} : { 'aria-describedby': undefined })}
      >
        <DialogTitle>{s('today.chooseTitle')}</DialogTitle>
        <div className="divide-y divide-(--outline-variant)">
          {item.choices.map((plan, index) => {
            const text = [
              s('document.exercises', { count: countExercises(plan.stages) }),
              s('load.minutes', { count: plan.minutes }),
            ].join(' · ')
            return (
              <RowButton
                key={`${plan.workout_index}:${plan.variant_index}`}
                title={workoutTitle(day, plan)}
                detail={index === 0 ? s('today.asPlanned', { text }) : text}
                disabled={start.isPending}
                onClick={() => begin(plan)}
              />
            )
          })}
        </div>
        {turns ? (
          <DialogDescription>{s('today.chooseText')}</DialogDescription>
        ) : null}
        {start.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, start.error)}
          </p>
        ) : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">{t('common.cancel')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
