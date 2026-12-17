import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Flame } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import {
  useGetWorkoutsToday,
  type PracticeVersion,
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
import { useCurrentUser } from '@/auth/session'
import { errorMessage } from '@/i18n/errors'
import { BreakOfferNotice } from './BreakOfferNotice'
import { useRefreshWorkouts } from './cache'
import { dateText } from './format'
import { startedHere, storeWorkout, submitWorkoutChange } from './outbox'
import { placeText, versionText, workoutTitle } from './place'
import { todayIn } from './programChoice'
import { WeightCard } from './WeightCard'

/** The day's screen: every active program's workout and practice for today, and the
 * body weight. */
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
            {item.kind === 'practice' ? (
              <PracticeCard item={item} />
            ) : (
              <TodayCard item={item} />
            )}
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

/** Starts today's workout (or practice day) and opens it; without a network it starts
 * on the device and is sent later (src/workouts/outbox.ts). */
function useBegin(item: TodayProgram) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const refresh = useRefreshWorkouts()
  const { timezone } = useCurrentUser()
  const start = useMutation({
    // Sent at once or kept in the outbox, never paused without a network.
    networkMode: 'always',
    mutationFn: ({ id, version }: { id: string; version?: PracticeVersion }) =>
      submitWorkoutChange(
        {
          kind: 'start',
          workoutId: id,
          body: { id, program_id: item.program_id, version },
        },
        todayIn(timezone),
      ),
    onSuccess: (workout, { id, version }) => {
      if (workout) {
        void refresh()
      } else {
        const planned =
          version === 'short' && item.short_workout
            ? item.short_workout
            : item.next_workout
        storeWorkout(
          queryClient,
          startedHere(id, item, planned, todayIn(timezone)),
          { asToday: true },
        )
      }
      void navigate(`/workouts/sessions/${id}`)
    },
  })
  const begin = (version?: PracticeVersion) =>
    start.mutate({ id: crypto.randomUUID(), version })
  return { start, begin }
}

function TodayCard({ item }: { item: TodayProgram }) {
  const { t, i18n } = useTranslation()
  const { start, begin } = useBegin(item)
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
            onClick={() => begin()}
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

/** A practice for today: its streak and the version to start, or the day in progress. */
function PracticeCard({ item }: { item: TodayProgram }) {
  const { t, i18n } = useTranslation()
  const { start, begin } = useBegin(item)
  const day = item.session
  const resting = !day && !item.scheduled
  const items = item.next_workout.exercises.length

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="break-words">{item.name}</CardTitle>
        <CardDescription>
          {day
            ? versionText(t, day.planned.variant_index)
            : resting
              ? `${t('workouts.practice.notToday')} · ${t(
                  'workouts.practice.nextOn',
                  { date: dateText(item.next_date, i18n.language) },
                )}`
              : t('workouts.practice.items', { count: items })}
        </CardDescription>
        {item.streak.current > 0 ? (
          <CardDescription className="flex items-center gap-1 font-medium text-foreground">
            <Flame aria-hidden="true" className="size-4 text-workouts" />
            {t('workouts.practice.streak', { count: item.streak.current })}
          </CardDescription>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3">
        {day ? <WorkoutState workout={day} /> : null}
        {day ? (
          <Button asChild variant={day.open ? 'default' : 'outline'}>
            <Link to={`/workouts/sessions/${day.id}`}>
              {day.open
                ? t('workouts.today.continue')
                : t('workouts.today.open')}
            </Link>
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button
              variant={resting ? 'outline' : 'default'}
              disabled={start.isPending}
              onClick={() => begin('full')}
            >
              {resting
                ? t('workouts.practice.doAnyway')
                : item.has_short_version
                  ? t('workouts.practice.full')
                  : t('workouts.practice.start')}
            </Button>
            {item.has_short_version ? (
              <Button
                variant="outline"
                disabled={start.isPending}
                onClick={() => begin('short')}
              >
                {t('workouts.practice.short')}
              </Button>
            ) : null}
          </div>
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

/** Sets (or a practice's items) done so far, or how the finished day went. */
export function WorkoutState({ workout }: { workout: WorkoutSessionResponse }) {
  const { t } = useTranslation()
  const practice = workout.kind === 'practice'
  const progress = { done: workout.done_sets, total: workout.total_sets }
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="tabular-nums">
        {practice
          ? t('workouts.practice.progress', progress)
          : t('workouts.session.progress', progress)}
      </span>
      {workout.status === 'done' ? (
        <Badge>{t('workouts.session.counted')}</Badge>
      ) : null}
      {workout.status === 'partial' ? (
        <Badge variant="secondary">
          {practice
            ? t('workouts.practice.partial')
            : t('workouts.session.partial')}
        </Badge>
      ) : null}
    </div>
  )
}
