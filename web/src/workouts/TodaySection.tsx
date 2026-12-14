import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import {
  useGetWorkoutsToday,
  useStartWorkout,
  type TodayProgram,
  type WorkoutSessionResponse,
} from '@/api/generated'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { errorMessage } from '@/i18n/errors'
import { BreakOfferNotice } from './BreakOfferNotice'
import { useRefreshWorkouts } from './cache'
import { dateText } from './format'
import { placeText, workoutTitle } from './place'
import { WeightCard } from './WeightCard'

/** The day's screen: every active program's workout for today and the body weight. */
export function TodaySection() {
  const { t } = useTranslation()
  const today = useGetWorkoutsToday()
  if (today.isPending) {
    return null
  }
  return (
    <section aria-labelledby="today-heading" className="space-y-3">
      <h2 id="today-heading" className="text-lg font-medium">
        {t('workouts.today.title')}
      </h2>
      {today.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(t, today.error)}
        </p>
      ) : null}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {today.data?.programs.map((item) => (
          <li key={item.program_id}>
            <TodayCard item={item} />
          </li>
        ))}
        {/* After the workouts, so they keep the first place on a phone. */}
        <li>
          <WeightCard />
        </li>
      </ul>
    </section>
  )
}

function TodayCard({ item }: { item: TodayProgram }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const refresh = useRefreshWorkouts()
  const start = useStartWorkout({
    mutation: {
      onSuccess: (workout) => {
        void refresh()
        void navigate(`/workouts/sessions/${workout.id}`)
      },
    },
  })
  const begin = () =>
    start.mutate({
      data: { id: crypto.randomUUID(), program_id: item.program_id },
    })
  const workout = item.session
  const shown = workout ? workout.planned : item.next_workout
  const resting = !workout && !item.scheduled

  return (
    <Card className="h-full">
      <CardHeader>
        <CardDescription className="break-words">{item.name}</CardDescription>
        <CardTitle className="break-words">
          {resting ? t('workouts.today.rest') : workoutTitle(shown)}
        </CardTitle>
        <CardDescription>
          {resting
            ? t('workouts.today.nextOn', {
                date: dateText(item.next_date, i18n.language),
              })
            : placeText(t, shown)}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {item.break_offer ? (
          <BreakOfferNotice
            programId={item.program_id}
            offer={item.break_offer}
          />
        ) : null}
        {workout ? <WorkoutState workout={workout} /> : null}
        {workout ? (
          <Button asChild variant={workout.open ? 'default' : 'outline'}>
            <Link to={`/workouts/sessions/${workout.id}`}>
              {workout.open
                ? t('workouts.today.continue')
                : t('workouts.today.open')}
            </Link>
          </Button>
        ) : (
          <Button
            variant={resting ? 'outline' : 'default'}
            disabled={start.isPending}
            onClick={begin}
          >
            {resting
              ? t('workouts.today.trainAnyway')
              : t('workouts.today.start')}
          </Button>
        )}
        {start.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, start.error)}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}

/** Sets done so far, or how the finished workout went. */
export function WorkoutState({ workout }: { workout: WorkoutSessionResponse }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="tabular-nums">
        {t('workouts.session.progress', {
          done: workout.done_sets,
          total: workout.total_sets,
        })}
      </span>
      {workout.status === 'done' ? (
        <Badge>{t('workouts.session.counted')}</Badge>
      ) : null}
      {workout.status === 'partial' ? (
        <Badge variant="secondary">{t('workouts.session.partial')}</Badge>
      ) : null}
    </div>
  )
}
