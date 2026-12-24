import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import {
  useGetWorkoutsToday,
  useUpdateProgram,
  type TodayProgram,
  type WorkoutSessionResponse,
} from '@/api/generated'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { LiftArt } from '@/illustrations/LiftArt'
import { TrophyArt } from '@/illustrations/TrophyArt'
import { openedFrom, openerOf, useLeaveTo } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { updateAddress } from '../addresses'
import { useRefreshWorkouts } from '../cache'
import { dayMonthText } from '../format'
import { hasWaitingChanges, useOutbox } from '../outbox'
import { neededSets, workoutTitle } from '../plan'
import { RecordActions } from './RecordActions'
import { useSessionChanges } from './useSessionChanges'

/** The program as it goes on after this workout; undefined until the server says. */
function useNext(workout: WorkoutSessionResponse): TodayProgram | undefined {
  const today = useGetWorkoutsToday()
  // An answer from before the workout was finished would name this one again.
  if (!today.isSuccess || today.isFetching) return undefined
  return today.data.programs.find(
    (item) =>
      item.program_id === workout.program_id && item.session?.id === workout.id,
  )
}

/** What the workout came to, right after it was finished, and what comes next. */
export function ResultPage({
  workout,
  back,
}: {
  workout: WorkoutSessionResponse
  back: string
}) {
  const { t, i18n } = useTranslation('workouts')
  const { t: day } = useTranslation('today')
  const navigate = useNavigate()
  const opener = openerOf(useLocation(), '')
  const leaveTo = useLeaveTo()
  const changes = useSessionChanges(workout)
  const waiting = hasWaitingChanges(useOutbox(), workout.id)
  const next = useNext(workout)
  const { done_sets: done, total_sets: total, workout: plan } = workout
  const counted = workout.status === 'done'
  const length = plan.total

  if (
    counted &&
    next?.progress.over &&
    length !== null &&
    plan.number === length
  ) {
    return <LastResult workout={workout} length={length} back={back} />
  }
  const turns = next && next.choices.filter(({ short }) => !short).length > 1
  const after =
    next &&
    (turns
      ? counted
        ? t('result.next', { name: workoutTitle(day, next.choices[0]) })
        : t('result.repeats', { name: plan.workout_name })
      : counted && next.streak.current > 0
        ? t('result.streak', { count: next.streak.current })
        : null)
  return (
    <Page title={t('result.title')} section="workouts">
      <Summary
        art={counted ? <TrophyArt /> : <LiftArt />}
        caption={dayMonthText(workout.date, i18n.language)}
        title={
          counted ? t('result.counted') : t('result.score', { done, total })
        }
        text={[
          counted
            ? t('result.sets', { done, total })
            : t('result.needed', { count: neededSets(total) }),
          waiting ? t('result.waiting') : after,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <Button onClick={() => leaveTo(back)}>{t('result.done')}</Button>
        <RecordActions
          workout={workout}
          changes={changes}
          back={back}
          onReopen={() =>
            void navigate('.', {
              replace: true,
              state: opener ? { from: opener } : null,
            })
          }
        />
        <Problem error={changes.error} />
      </Summary>
    </Page>
  )
}

/** The last workout of a program: what to do next is up to the member. */
function LastResult({
  workout,
  length,
  back,
}: {
  workout: WorkoutSessionResponse
  length: number
  back: string
}) {
  const { t } = useTranslation('workouts')
  const navigate = useNavigate()
  const location = useLocation()
  const leaveTo = useLeaveTo()
  const refresh = useRefreshWorkouts()
  const repeat = useUpdateProgram({
    mutation: {
      onSuccess: () => {
        void refresh()
        leaveTo(back)
      },
    },
  })
  return (
    <Page title={t('result.title')} section="workouts">
      <Summary
        art={<TrophyArt />}
        caption={t('result.overTitle')}
        title={t('result.score', { done: length, total: length })}
        text={t('result.overText')}
      >
        <Button
          onClick={() =>
            void navigate(updateAddress(workout.program_id), {
              state: openedFrom(location),
            })
          }
        >
          {t('result.overUpdate')}
        </Button>
        <Button
          variant="secondary"
          pending={repeat.isPending}
          onClick={() =>
            repeat.mutate({
              programId: workout.program_id,
              data: { starts_over: true },
            })
          }
        >
          {t('result.overRepeat')}
        </Button>
        <Button variant="ghost" onClick={() => leaveTo(back)}>
          {t('result.later')}
        </Button>
        <Problem error={repeat.error} />
      </Summary>
    </Page>
  )
}

function Problem({ error }: { error: unknown }) {
  const { t } = useTranslation()
  return error ? (
    <p role="alert" className="text-sm text-destructive">
      {errorMessage(t, error)}
    </p>
  ) : null
}
