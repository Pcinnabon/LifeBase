import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, CloudOff, Play } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import {
  getGetWorkoutSessionQueryKey,
  useDeleteWorkoutSession,
  useGetProgram,
  useGetWorkoutSession,
  useUpdateWorkoutSession,
  type Dose,
  type WorkoutSessionResponse,
  type WorkoutStatus,
} from '@/api/generated'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useHoldAppUpdate } from '@/pwa/hold'
import { useWakeLock } from '@/pwa/wakeLock'
import { cn } from '@/lib/utils'
import { useRefreshWorkouts } from './cache'
import { doseText } from './format'
import {
  dropUnsentWorkout,
  forgetWorkout,
  hasWaitingChanges,
  storeWorkout,
  submitWorkoutChange,
  useOutbox,
  type WorkoutChange,
} from './outbox'
import { LoadCard } from './LoadCard'
import {
  COUNTED_SHARE,
  counts,
  placeText,
  versionText,
  workoutTitle,
} from './place'
import { RestEndedNote, TimerBar } from './TimerBar'
import { WorkoutState } from './TodaySection'
import { useWorkoutTimer } from './useWorkoutTimer'

/** One logged workout: warmup, exercises with their sets as cells, finishing; a
 * practice's day as a checklist of its items. */
export function WorkoutSessionPage() {
  const { t } = useTranslation()
  const { sessionId = '' } = useParams()
  const query = useGetWorkoutSession(sessionId)

  if (query.isPending) {
    return <p className="text-muted-foreground">{t('common.loading')}</p>
  }
  if (query.isError) {
    return (
      <div className="space-y-3">
        <BackLink />
        <p role="alert" className="text-destructive">
          {errorMessage(t, query.error)}
        </p>
      </div>
    )
  }
  return <WorkoutView workout={query.data} />
}

function BackLink() {
  const { t } = useTranslation()
  return (
    <Button asChild variant="link" className="h-auto px-0">
      <Link to="/workouts">{t('workouts.backToSection')}</Link>
    </Button>
  )
}

type Dialog = 'finish' | 'discard' | null

function WorkoutView({ workout }: { workout: WorkoutSessionResponse }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const refresh = useRefreshWorkouts()
  const program = useGetProgram(workout.program_id)
  const [dialog, setDialog] = useState<Dialog>(null)
  const waiting = hasWaitingChanges(useOutbox(), workout.id)
  // No "new version" banner while the workout is open: a reload would stop its timer.
  useHoldAppUpdate(workout.status == null)
  // The screen stays on while the workout is open: timers and ticks stay in view.
  useWakeLock(workout.status == null)
  const key = getGetWorkoutSessionQueryKey(workout.id)
  const current = () =>
    queryClient.getQueryData<WorkoutSessionResponse>(key) ?? workout
  const store = (next: WorkoutSessionResponse) =>
    storeWorkout(queryClient, next)
  // Ticks, the warmup and finishing work without a network too: they wait in the
  // outbox (null answer) and the page shows them as made.
  const submit = (change: WorkoutChange) =>
    submitWorkoutChange(change, workout.date)
  // Taps are shown at once; the server's answer is read once no tap is on its way, so
  // a slow answer never undoes a later tap.
  const pending = useRef(0)
  const mark = useMutation({
    mutationFn: submit,
    // Sent at once or kept in the outbox, never paused without a network.
    networkMode: 'always',
    onSettled: (answer) => {
      pending.current -= 1
      if (pending.current === 0 && answer) {
        void queryClient.invalidateQueries({ queryKey: key })
      }
    },
  })
  const update = useMutation({
    mutationFn: submit,
    // Sent at once or kept in the outbox, never paused without a network.
    networkMode: 'always',
    onSuccess: (next) => {
      if (!next) return
      store(next)
      void refresh()
    },
  })
  const reopen = useUpdateWorkoutSession({
    mutation: {
      onSuccess: (next) => {
        store(next)
        void refresh()
      },
    },
  })
  const finish = useMutation({
    mutationFn: submit,
    // Sent at once or kept in the outbox, never paused without a network.
    networkMode: 'always',
    onSuccess: (next) => {
      if (next) {
        store(next)
        void refresh()
      } else {
        store(finishedHere(current()))
      }
      void navigate('/workouts')
    },
  })
  const discard = useDeleteWorkoutSession({
    mutation: {
      onSuccess: () => {
        queryClient.removeQueries({ queryKey: key })
        void refresh()
        void navigate('/workouts', { replace: true })
      },
    },
  })

  const markSet = (exercise: number, set: number, done: boolean) => {
    const before = current()
    const sets = before.sets.map((item) =>
      item.exercise === exercise && item.set === set ? { ...item, done } : item,
    )
    store({
      ...before,
      sets,
      done_sets: sets.filter((item) => item.done).length,
    })
    pending.current += 1
    mark.mutate({
      kind: 'sets',
      workoutId: workout.id,
      body: { sets: [{ exercise, set, done }] },
    })
  }
  // A timed set or warmup item ticks itself off when its time is up; the rest (after a
  // set) follows on its own.
  const clock = useWorkoutTimer((exercise, set, part) => {
    if (part === 'warmup') {
      if (!current().warmup_done.includes(exercise))
        toggleWarmup(exercise, true)
      return
    }
    markSet(exercise, set, true)
  })

  const toggleSet = (exercise: number, set: number) => {
    const done = !workout.sets.some(
      (item) => item.exercise === exercise && item.set === set && item.done,
    )
    markSet(exercise, set, done)
    if (done) {
      clock.startRest(workout.planned.exercises[exercise].load)
    }
  }

  function toggleWarmup(index: number, done: boolean) {
    const before = current()
    const chosen = done
      ? [...before.warmup_done, index]
      : before.warmup_done.filter((item) => item !== index)
    store({ ...before, warmup_done: chosen })
    update.mutate({
      kind: 'update',
      workoutId: workout.id,
      body: { warmup_done: chosen },
    })
  }

  const finishNow = () =>
    finish.mutate({
      kind: 'update',
      workoutId: workout.id,
      body: { finished: true },
    })
  const discardNow = async () => {
    // A workout started without a network that never reached the server goes at once.
    if (await dropUnsentWorkout(workout.id)) {
      forgetWorkout(queryClient, workout.id)
      void refresh()
      void navigate('/workouts', { replace: true })
      return
    }
    discard.mutate({ workoutId: workout.id })
  }
  const planned = workout.planned
  const practice = workout.kind === 'practice'
  const counted = counts(workout.done_sets, workout.total_sets)
  const open = workout.open
  const error = mark.error ?? update.error ?? reopen.error

  const timer = clock.timer
  const timedExercise =
    timer?.kind !== 'set'
      ? null
      : timer.part === 'warmup'
        ? planned.warmup[timer.exercise].name
        : planned.exercises[timer.exercise].name

  return (
    <div
      className={cn(
        'space-y-6',
        (timer || clock.restEndedAt !== null) && 'pb-24',
      )}
    >
      <div className="space-y-2">
        <BackLink />
        {program.data && !practice ? (
          <p className="text-sm text-muted-foreground">
            {program.data.definition.name}
          </p>
        ) : null}
        <h1 className="text-2xl font-semibold break-words">
          {practice ? planned.day_type_name : workoutTitle(planned)}
        </h1>
        <p className="text-muted-foreground">
          {practice
            ? versionText(t, planned.variant_index)
            : placeText(t, planned)}
          {planned.focus ? ` · ${planned.focus}` : ''}
        </p>
        <p className="text-sm text-muted-foreground">
          {new Intl.DateTimeFormat(i18n.language, {
            dateStyle: 'full',
            timeZone: 'UTC',
          }).format(new Date(`${workout.date}T00:00:00Z`))}
        </p>
        <WorkoutState workout={workout} />
        {waiting ? (
          <p
            role="status"
            className="flex items-center gap-2 text-sm text-muted-foreground"
          >
            <CloudOff aria-hidden="true" className="size-4 shrink-0" />
            {t('workouts.outbox.waitingHere')}
          </p>
        ) : null}
        <Progress
          done={workout.done_sets}
          total={workout.total_sets}
          practice={practice}
        />
      </div>

      {planned.warmup.length > 0 ? (
        <section aria-labelledby="warmup-heading" className="space-y-3">
          <h2 id="warmup-heading" className="text-lg font-medium">
            {t('workouts.warmup')}
          </h2>
          <ol className="grid gap-2 lg:grid-cols-2">
            {planned.warmup.map((item, index) => (
              <ChecklistItem
                key={index}
                name={item.name}
                tip={item.tip}
                dose={item.dose}
                done={workout.warmup_done.includes(index)}
                open={open}
                timerRunning={timer?.kind === 'set'}
                onToggle={(done) => toggleWarmup(index, done)}
                onStartTimer={() => clock.startWarmup(index, item.dose)}
              />
            ))}
          </ol>
        </section>
      ) : null}

      {practice ? (
        <section aria-labelledby="checklist-heading" className="space-y-3">
          <h2 id="checklist-heading" className="text-lg font-medium">
            {t('workouts.practice.checklist')}
          </h2>
          <ol className="grid gap-2 lg:grid-cols-2">
            {planned.exercises.map((item, index) => (
              <ChecklistItem
                key={index}
                name={item.name}
                tip={item.tip}
                dose={item.load}
                done={workout.sets.some(
                  (row) => row.exercise === index && row.done,
                )}
                open={open}
                timerRunning={timer?.kind === 'set'}
                onToggle={() => toggleSet(index, 0)}
                onStartTimer={() => clock.startSet(index, 0, item.load)}
              />
            ))}
          </ol>
        </section>
      ) : (
        <section aria-labelledby="exercises-heading" className="space-y-3">
          <h2 id="exercises-heading" className="text-lg font-medium">
            {t('workouts.session.exercises')}
          </h2>
          <ol className="grid gap-3 lg:grid-cols-2">
            {planned.exercises.map((exercise, exerciseIndex) => (
              <li key={exerciseIndex} className="space-y-2">
                <LoadCard
                  name={exercise.name}
                  tip={exercise.tip}
                  load={exercise.load}
                >
                  <div
                    role="group"
                    aria-label={t('workouts.session.setsOf', {
                      name: exercise.name,
                    })}
                    className="mt-3 flex flex-wrap gap-2"
                  >
                    {workout.sets
                      .filter((item) => item.exercise === exerciseIndex)
                      .map((item) => (
                        <button
                          key={item.set}
                          type="button"
                          aria-pressed={item.done}
                          aria-label={t('workouts.session.setLabel', {
                            number: item.set + 1,
                            total: exercise.load.sets,
                          })}
                          disabled={!open}
                          onClick={() => toggleSet(exerciseIndex, item.set)}
                          className={cn(
                            'flex size-12 items-center justify-center rounded-lg border text-base font-medium tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default',
                            item.done
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'bg-background hover:bg-accent',
                          )}
                        >
                          {item.done ? (
                            <Check className="size-5" aria-hidden="true" />
                          ) : (
                            item.set + 1
                          )}
                        </button>
                      ))}
                  </div>
                  {open && exercise.load.duration_seconds != null ? (
                    <TimedSetButton
                      workout={workout}
                      exercise={exerciseIndex}
                      running={timer?.kind === 'set'}
                      onStart={(set) =>
                        clock.startSet(exerciseIndex, set, exercise.load)
                      }
                    />
                  ) : null}
                </LoadCard>
              </li>
            ))}
          </ol>
        </section>
      )}

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {open ? (
          <>
            <Button
              disabled={finish.isPending}
              onClick={() => (counted ? finishNow() : setDialog('finish'))}
            >
              {t('workouts.session.finish')}
            </Button>
            <Button variant="outline" onClick={() => setDialog('discard')}>
              {t('workouts.session.discard')}
            </Button>
          </>
        ) : null}
        {workout.reopenable ? (
          <Button
            variant="outline"
            disabled={reopen.isPending}
            onClick={() =>
              reopen.mutate({
                workoutId: workout.id,
                data: { finished: false },
              })
            }
          >
            {t('workouts.session.reopen')}
          </Button>
        ) : null}
      </div>

      {timer ? (
        <TimerBar
          timer={timer}
          now={clock.now}
          exerciseName={timedExercise}
          onAddRest={clock.addRest}
          onStop={clock.stop}
        />
      ) : clock.restEndedAt !== null ? (
        <RestEndedNote
          endedAt={clock.restEndedAt}
          now={clock.now}
          onDismiss={clock.dismissRestEnded}
        />
      ) : null}

      <ConfirmDialog
        open={dialog === 'finish'}
        onOpenChange={(value) => setDialog(value ? 'finish' : null)}
        title={
          practice
            ? t('workouts.practice.finishEarlyTitle')
            : t('workouts.session.finishEarlyTitle')
        }
        text={
          practice
            ? t('workouts.practice.finishEarlyText')
            : t('workouts.session.finishEarlyText')
        }
        confirm={t('workouts.session.finish')}
        pending={finish.isPending}
        error={finish.error}
        onConfirm={finishNow}
      />
      <ConfirmDialog
        open={dialog === 'discard'}
        onOpenChange={(value) => setDialog(value ? 'discard' : null)}
        title={
          practice
            ? t('workouts.practice.discardTitle')
            : t('workouts.session.discardTitle')
        }
        text={
          practice
            ? t('workouts.practice.discardText')
            : t('workouts.session.discardText')
        }
        confirm={t('workouts.session.discard')}
        pending={discard.isPending}
        error={discard.error}
        onConfirm={() => void discardNow()}
      />
    </div>
  )
}

/** A workout finished while its changes wait to be sent, as the server will log it:
 * counted from 70% of its sets. */
function finishedHere(workout: WorkoutSessionResponse): WorkoutSessionResponse {
  const status: WorkoutStatus = counts(workout.done_sets, workout.total_sets)
    ? 'done'
    : 'partial'
  return {
    ...workout,
    status,
    open: false,
    finished_at: new Date().toISOString(),
  }
}

/** A warmup or practice item: a large tick button, its name, dose and tip, and for a
 * timed item a timer that ticks it off when the time is up. */
function ChecklistItem({
  name,
  tip,
  dose,
  done,
  open,
  timerRunning,
  onToggle,
  onStartTimer,
}: {
  name: string
  tip?: string
  dose: Dose
  done: boolean
  open: boolean
  /** A timed item is running: only one timer at a time. */
  timerRunning: boolean
  onToggle: (done: boolean) => void
  onStartTimer: () => void
}) {
  const { t, i18n } = useTranslation()
  return (
    <li className="flex items-start gap-3 rounded-lg border p-3">
      <button
        type="button"
        aria-pressed={done}
        aria-label={t('workouts.practice.itemLabel', { name })}
        disabled={!open}
        onClick={() => onToggle(!done)}
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default',
          done
            ? 'border-primary bg-primary text-primary-foreground'
            : 'bg-background hover:bg-accent',
        )}
      >
        {done ? <Check className="size-5" aria-hidden="true" /> : null}
      </button>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="font-medium break-words">{name}</p>
        <p className="text-sm text-muted-foreground">
          {doseText(t, i18n.language, dose)}
        </p>
        {tip ? <p className="text-sm text-muted-foreground">{tip}</p> : null}
        {open && !done && dose.duration_seconds != null ? (
          <Button
            variant="secondary"
            size="sm"
            className="mt-2"
            disabled={timerRunning}
            onClick={onStartTimer}
          >
            <Play aria-hidden="true" />
            {t('workouts.practice.startTimer')}
          </Button>
        ) : null}
      </div>
    </li>
  )
}

/** "Start set 2": runs the next timed set that is not done yet. */
function TimedSetButton({
  workout,
  exercise,
  running,
  onStart,
}: {
  workout: WorkoutSessionResponse
  exercise: number
  running: boolean
  onStart: (set: number) => void
}) {
  const { t } = useTranslation()
  const next = workout.sets.find(
    (item) => item.exercise === exercise && !item.done,
  )
  if (!next) {
    return null
  }
  return (
    <Button
      variant="secondary"
      size="sm"
      className="mt-3"
      disabled={running}
      onClick={() => onStart(next.set)}
    >
      <Play aria-hidden="true" />
      {t('workouts.timer.startSet', { number: next.set + 1 })}
    </Button>
  )
}

function Progress({
  done,
  total,
  practice,
}: {
  done: number
  total: number
  practice: boolean
}) {
  const { t } = useTranslation()
  const share = total === 0 ? 0 : done / total
  return (
    <div className="space-y-1">
      <div
        role="progressbar"
        aria-label={
          practice
            ? t('workouts.practice.progressLabel')
            : t('workouts.session.progressLabel')
        }
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        className="relative h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${share * 100}%` }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-y-0 w-px bg-foreground/50"
          style={{ left: `${COUNTED_SHARE * 100}%` }}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {practice ? t('workouts.practice.rule') : t('workouts.session.rule')}
      </p>
    </div>
  )
}
