import { useTranslation } from 'react-i18next'
import { useShiftPlan, type BreakOffer } from '@/api/generated'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useRefreshWorkouts } from './cache'

/** After a break: go back in the plan, or keep it. Asked once per break. */
export function BreakOfferNotice({
  programId,
  offer,
}: {
  programId: string
  offer: BreakOffer
}) {
  const { t } = useTranslation()
  const refresh = useRefreshWorkouts()
  const answer = useShiftPlan({ mutation: { onSuccess: () => refresh() } })
  const reply = (action: 'accept_break' | 'decline_break') =>
    answer.mutate({ programId, data: { action } })

  return (
    <div
      role="group"
      aria-label={t('workouts.breakOffer.label')}
      className="space-y-3 rounded-lg border border-dashed p-3 text-sm"
    >
      <p>
        {t('workouts.breakOffer.text', {
          count: offer.days,
          weeks: t('workouts.breakOffer.weeks', { count: offer.weeks }),
          workouts: offer.workouts,
        })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          pending={answer.isPending}
          onClick={() => reply('accept_break')}
        >
          {t('workouts.breakOffer.accept')}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          pending={answer.isPending}
          onClick={() => reply('decline_break')}
        >
          {t('workouts.breakOffer.decline')}
        </Button>
      </div>
      {answer.error ? (
        <p role="alert" className="text-destructive">
          {errorMessage(t, answer.error)}
        </p>
      ) : null}
    </div>
  )
}
