import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams } from 'react-router'
import {
  useGetProgram,
  useGetWorkoutSession,
  type PlanStage,
  type WorkoutSessionResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { LoadFailed } from '@/components/LoadFailed'
import { NoteField } from '@/components/NoteField'
import { PageLoading } from '@/components/PageLoading'
import { Tone } from '@/components/Tone'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { BarTabs } from '@/layout/BarTabs'
import { useCloseTarget } from '@/layout/closeTarget'
import { Page } from '@/layout/Page'
import { cn } from '@/lib/utils'
import { useHoldAppUpdate } from '@/pwa/hold'
import { useOnline } from '@/pwa/online'
import { useWakeLock } from '@/pwa/wakeLock'
import { dayAddress, TODAY } from '../addresses'
import { dayMonthText } from '../format'
import { NOTE_LENGTH } from '../limits'
import { counts, inColumns, neededSets, workoutOf } from '../plan'
import { RefusedChanges } from '../RefusedChanges'
import type { SetPlace } from '../timer'
import { useWorkoutTimer } from '../useWorkoutTimer'
import { AboutExercise } from './AboutExercise'
import { Exercises } from './Exercises'
import { RecordActions } from './RecordActions'
import { ResultPage } from './ResultPage'
import { SessionProgress } from './SessionProgress'
import { TimerBar } from './TimerBar'
import { TimerScreen } from './TimerScreen'
import { useSessionChanges, type SessionChanges } from './useSessionChanges'

/** Where Back leads and whether the workout has just been finished. */
interface SessionState {
  from?: string
  result?: boolean
}

function sessionState(state: unknown): SessionState {
  if (typeof state !== 'object' || state === null) return {}
  return {
    from:
      'from' in state && typeof state.from === 'string'
        ? state.from
        : undefined,
    result: 'result' in state && state.result === true,
  }
}

/** One workout: the open one, a finished one from the calendar, or its result right
 * after finishing. All three are the same page with the same address. */
export function SessionPage() {
  const { t } = useTranslation()
  const { sessionId = '' } = useParams()
  const { from, result } = sessionState(useLocation().state)
  const close = useCloseTarget()
  const query = useGetWorkoutSession(sessionId)
  // A workout that was open here goes straight to its result, with no glimpse of the
  // record in between. The address remembers it for a reload.
  const [openHere, setOpenHere] = useState<string | null>(null)
  if (query.data?.open && openHere !== sessionId) setOpenHere(sessionId)
  if (query.data) {
    const workout = query.data
    const back = from ?? (workout.open ? TODAY : dayAddress(workout.date))
    return (result || openHere === sessionId) && !workout.open ? (
      <ResultPage workout={workout} back={from ?? TODAY} />
    ) : (
      <Session
        key={`${workout.id}:${workout.open}`}
        workout={workout}
        back={back}
      />
    )
  }
  return (
    <Page
      title={t('sections.workouts.title')}
      section="workouts"
      back={from ?? TODAY}
      close={close}
    >
      {query.isError ? (
        <>
          {/* A workout started without a network that the server did not take. */}
          <Block className="empty:hidden">
            <RefusedChanges />
          </Block>
          <LoadFailed
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        </>
      ) : (
        <PageLoading shape="rows" />
      )}
    </Page>
  )
}

function isStageDone(
  { exercises }: PlanStage,
  index: number,
  { marks }: WorkoutSessionResponse,
): boolean {
  const total = exercises.reduce((sum, { sets }) => sum + sets.length, 0)
  return (
    marks.filter((mark) => mark.stage === index && mark.done).length >= total
  )
}

/** An open workout opens at the first stage with something to do, a record at its main
 * part. */
function firstStage(workout: WorkoutSessionResponse): number {
  const { stages } = workout.workout
  const index = stages.findIndex((stage, i) =>
    workout.open ? !isStageDone(stage, i, workout) : stage.required !== false,
  )
  return Math.max(0, index)
}

function Session({
  workout,
  back,
}: {
  workout: WorkoutSessionResponse
  back: string
}) {
  const { t: s, i18n } = useTranslation('workouts')
  const { t: day } = useTranslation('today')
  const { t } = useTranslation()
  const { open, workout: plan } = workout
  const { stages } = plan
  const close = useCloseTarget()
  const changes = useSessionChanges(workout)
  const [stage, setStage] = useState(() => firstStage(workout))
  const [about, setAbout] = useState<number | null>(null)
  const [expanded, setExpanded] = useState(false)
  // No "new version" banner while the workout is open: a reload would stop its timer.
  useHoldAppUpdate(open)
  // The screen stays on while the workout is open: timers and ticks stay in view.
  useWakeLock(open)

  const clock = useWorkoutTimer((place) => changes.markSet(place, true))
  // A change of the plan can leave fewer stages than the one that is shown.
  const shown = Math.min(stage, stages.length - 1)
  const current = stages[shown]
  const last = shown === stages.length - 1
  const goTo = (index: number) => {
    setStage(index)
    window.scrollTo(0, 0)
  }
  const exerciseOf = (place: SetPlace) =>
    stages[place.stage].exercises[place.exercise]

  const failure = changes.error ? (
    <p role="alert" className="w-full text-sm text-destructive">
      {errorMessage(t, changes.error)}
    </p>
  ) : null
  const title = workoutOf(day, workout.program_name, plan)
  const place = open
    ? plan.total === null
      ? null
      : s('today.place', { number: plan.number, total: plan.total })
    : dayMonthText(workout.date, i18n.language)

  return (
    <Tone section="workouts">
      <Page
        title={workout.program_name}
        sub={[title, place].filter(Boolean).join(' · ') || undefined}
        section="workouts"
        // An open workout is put aside with the cross, a record is one level down.
        back={open ? undefined : back}
        close={open ? back : close}
        closeLabel={open ? t('common.close') : undefined}
        offline={s('session.offline')}
        className={cn(
          inColumns(current) && 'max-w-260 md:px-8',
          (clock.timer || clock.ended?.unseen) && 'pb-30 md:pb-30',
        )}
        tabs={
          <>
            <SessionProgress workout={workout} />
            {stages.length > 1 ? (
              <BarTabs
                label={s('session.stages')}
                current={String(shown)}
                tabs={stages.map((item, index) => ({
                  id: String(index),
                  label: item.name || s('session.stage', { number: index + 1 }),
                  done: isStageDone(item, index, workout),
                  onSelect: () => goTo(index),
                }))}
              />
            ) : null}
          </>
        }
      >
        {open ? <Version workout={workout} changes={changes} /> : null}
        {current.required === false ? (
          <Block>
            <p className="text-muted-foreground">{s('session.optional')}</p>
          </Block>
        ) : null}
        <Exercises
          stage={current}
          index={shown}
          marks={workout.marks}
          open={open}
          timing={clock.timer?.kind === 'set'}
          onAbout={setAbout}
          onToggle={(set, done) => {
            changes.markSet(set, done)
            const { rest_seconds: rest } = exerciseOf(set)
            if (done && rest) clock.startRest(rest)
          }}
          onStart={(set) => {
            const exercise = exerciseOf(set)
            clock.startSet(set, {
              name: exercise.name,
              seconds: exercise.sets[set.set].duration_seconds ?? 0,
              perSide: exercise.per_side === true,
              rest: exercise.rest_seconds ?? 0,
            })
            setExpanded(true)
          }}
          end={
            open ? (
              <>
                {failure}
                {last ? (
                  <Finish workout={workout} changes={changes} />
                ) : (
                  <Button
                    className="lg:min-w-50"
                    onClick={() => goTo(shown + 1)}
                  >
                    {s('session.next')}
                  </Button>
                )}
              </>
            ) : null
          }
        />
        {open ? null : (
          <RecordEnd workout={workout} changes={changes} back={back}>
            {failure}
          </RecordEnd>
        )}
      </Page>
      {open ? (
        <>
          <TimerBar clock={clock} onExpand={() => setExpanded(true)} />
          <TimerScreen
            clock={clock}
            open={expanded}
            onOpenChange={setExpanded}
          />
        </>
      ) : null}
      {about === null || !current.exercises[about] ? null : (
        <AboutExercise
          key={`${shown}:${about}`}
          workout={workout}
          stage={shown}
          exercise={about}
          onReplan={() => changes.replan.run(plan.variant_index)}
          onClose={() => setAbout(null)}
        />
      )}
    </Tone>
  )
}

/** Full or short, where the program has both. Ticks of the exercises that are in both
 * stay. It needs the server, which plans the workout. */
function Version({
  workout: { workout: plan, program_id },
  changes,
}: {
  workout: WorkoutSessionResponse
  changes: SessionChanges
}) {
  const { t } = useTranslation('workouts')
  const online = useOnline()
  const program = useGetProgram(program_id)
  // The full version to go back to: the one the workout was started with.
  const [started] = useState(plan.short ? null : plan.variant_index)
  const variants =
    program.data?.document.workouts[plan.workout_index]?.variants ?? []
  const minutes = program.data?.minutes[plan.workout_index] ?? []
  const short = variants.findIndex((variant) => variant.short)
  const full = started ?? variants.findIndex((variant) => !variant.short)
  if (short < 0 || full < 0) return null
  return (
    <Block>
      <Choices
        label={t('session.version')}
        className="md:max-w-90"
        disabled={!online || changes.replan.pending}
        options={[
          {
            value: String(full),
            label: t('session.full', { count: minutes[full] ?? plan.minutes }),
          },
          {
            value: String(short),
            label: t('session.short', {
              count: minutes[short] ?? plan.minutes,
            }),
          },
        ]}
        value={String(plan.variant_index)}
        onChange={(variant) => {
          // Its error is shown with the other changes of the page.
          changes.replan.run(Number(variant)).catch(() => undefined)
        }}
      />
    </Block>
  )
}

/** A note and the end of the workout, at the end of the last block. With too few sets it
 * asks first. */
function Finish({
  workout,
  changes,
}: {
  workout: WorkoutSessionResponse
  changes: SessionChanges
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const navigate = useNavigate()
  const location = useLocation()
  const [note, setNote] = useState(workout.note)
  const [asking, setAsking] = useState(false)
  const program = useGetProgram(workout.program_id)
  const { done_sets: done, total_sets: total, workout: plan } = workout
  const turns = program.data
    ? program.data.document.workouts.some(
        ({ variants }) => variants.filter(({ short }) => !short).length > 1,
      ) || program.data.document.workouts.length > 1
    : plan.letter_index !== null
  const finish = () =>
    changes.finish.run(note, () => {
      window.scrollTo(0, 0)
      void navigate('.', {
        replace: true,
        state: { ...sessionState(location.state), result: true },
      })
    })
  return (
    <>
      <div className="w-full pb-3">
        <NoteField
          label={s('session.note')}
          hint={s('session.noteHint')}
          value={note}
          maxLength={NOTE_LENGTH}
          onChange={({ target }) => setNote(target.value)}
          onBlur={() => changes.saveNote(note)}
        />
      </div>
      {changes.finish.error && !asking ? (
        <p role="alert" className="w-full text-sm text-destructive">
          {errorMessage(t, changes.finish.error)}
        </p>
      ) : null}
      <Button
        className="lg:min-w-50"
        pending={changes.finish.pending && !asking}
        onClick={() => (counts(done, total) ? finish() : setAsking(true))}
      >
        {s('session.finish')}
      </Button>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogTitle>{s('session.finishTitle')}</DialogTitle>
          <DialogDescription>
            {[
              s('session.finishDone', { done, total }),
              s('session.finishNeeded', { count: neededSets(total) - done }),
              turns
                ? s('session.finishRepeats', { name: plan.workout_name })
                : s('session.finishStreak'),
            ].join(' ')}
          </DialogDescription>
          {changes.finish.error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(t, changes.finish.error)}
            </p>
          ) : null}
          <DialogFooter>
            <Button onClick={() => setAsking(false)}>
              {s('session.keepGoing')}
            </Button>
            <Button
              variant="secondary"
              pending={changes.finish.pending}
              onClick={finish}
            >
              {s('session.finishNow')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function RecordEnd({
  children,
  ...props
}: {
  workout: WorkoutSessionResponse
  changes: SessionChanges
  back: string
  /** What went wrong, above the buttons. */
  children: ReactNode
}) {
  const { t } = useTranslation('workouts')
  const { note } = props.workout
  return (
    <Block
      title={note ? t('session.note') : undefined}
      actions={
        <>
          {children}
          <RecordActions {...props} />
        </>
      }
    >
      {note ? <p className="break-words whitespace-pre-line">{note}</p> : null}
    </Block>
  )
}
