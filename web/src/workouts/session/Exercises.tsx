import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { PlanExercise, PlanStage, SetMark } from '@/api/generated'
import { Block } from '@/components/Block'
import { TickIcon } from '@/components/TickIcon'
import { cn } from '@/lib/utils'
import { conditions, doseText, setText } from '../load'
import { inColumns } from '../plan'
import { clockText, type SetPlace } from '../timer'

interface Actions {
  /** False for a record: it only shows what was done. */
  open: boolean
  /** One timed set at a time. */
  timing: boolean
  onToggle: (place: SetPlace, done: boolean) => void
  onStart: (place: SetPlace) => void
  onAbout: (exercise: number) => void
}

interface ExerciseProps extends Actions {
  stage: number
  index: number
  exercise: PlanExercise
  /** Which of its sets are done. */
  done: readonly boolean[]
}

function Tick({ done }: { done: boolean }) {
  return (
    <i aria-hidden="true" className="set-tick">
      <TickIcon drawn={done} className="size-5" />
    </i>
  )
}

/** The name of an exercise; it opens the description while the workout is open. */
function Name({ exercise, index, open, onAbout }: ExerciseProps) {
  const { t } = useTranslation('workouts')
  if (!open) return exercise.name
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={t('session.about', { name: exercise.name })}
      onClick={() => onAbout(index)}
      className="flex max-w-full items-center gap-1 text-left break-words"
    >
      <span className="min-w-0">{exercise.name}</span>
      <ChevronRight
        aria-hidden="true"
        className="size-4.5 shrink-0 text-muted-foreground"
      />
    </button>
  )
}

/** A set with a time starts the timer, which ticks it off. */
function StartTimer({
  exercise,
  place,
  timing,
  onStart,
  children,
}: Pick<ExerciseProps, 'exercise' | 'timing' | 'onStart'> & {
  place: SetPlace
  children: (time: string) => string
}) {
  const { t } = useTranslation('workouts')
  const time = clockText(exercise.sets[place.set].duration_seconds ?? 0)
  return (
    <button
      type="button"
      disabled={timing}
      aria-label={t('session.startTimerOf', { time, name: exercise.name })}
      onClick={() => onStart(place)}
      className="min-h-12 shrink-0 pl-3 text-base font-semibold text-on-tone-container disabled:opacity-50"
    >
      {children(time)}
    </button>
  )
}

function isTimed(exercise: PlanExercise, set: number): boolean {
  return (exercise.sets[set].duration_seconds ?? 0) > 0
}

/** An exercise done in one go is a row: the box marks it, the name opens its
 * description, the time starts the timer. */
function SingleExercise(props: ExerciseProps) {
  const { stage, index, exercise, open, onToggle } = props
  const { t, i18n } = useTranslation('workouts')
  const [done] = props.done
  const place = { stage, exercise: index, set: 0 }
  const detail = [...conditions(t, exercise), exercise.hint].filter(Boolean)
  return (
    <div className="flex min-h-15 items-center py-2">
      <button
        type="button"
        aria-pressed={done}
        aria-label={t('session.mark', { name: exercise.name })}
        disabled={!open}
        onClick={() => onToggle(place, !done)}
        className="flex h-12 w-11 shrink-0 items-center"
      >
        <Tick done={done} />
      </button>
      <div className="min-w-0 flex-1">
        <div className="text-base/5.5 font-semibold">
          <Name {...props} />
        </div>
        {detail.length > 0 ? (
          <small className="block text-sm/5 break-words text-muted-foreground">
            {detail.join(' · ')}
          </small>
        ) : null}
      </div>
      {open && !done && isTimed(exercise, 0) ? (
        <StartTimer {...props} place={place}>
          {(time) => time}
        </StartTimer>
      ) : (
        <span className="shrink-0 pl-3 text-base text-muted-foreground">
          {setText(t, i18n.language, exercise.sets[0])}
        </span>
      )}
    </div>
  )
}

/** An exercise with several sets has a block of its own, with a row for each set. */
function ExerciseBlock(props: ExerciseProps) {
  const { stage, index, exercise, done, open, onToggle } = props
  const { t, i18n } = useTranslation('workouts')
  const facts = conditions(t, exercise)
  return (
    <Block aria-label={exercise.name}>
      <header className="flex items-baseline justify-between gap-4">
        <h3 className="min-w-0 text-[1.0625rem]/6 font-bold">
          <Name {...props} />
        </h3>
        <b className="shrink-0 font-heading text-xl/6 tracking-[-0.035em]">
          {doseText(t, exercise.sets)}
        </b>
      </header>
      {facts.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {facts.map((fact) => (
            <li
              key={fact}
              className="rounded-md bg-tone-container px-2.5 py-1 text-sm/5 font-medium text-on-tone-container"
            >
              {fact}
            </li>
          ))}
        </ul>
      ) : null}
      {exercise.hint ? (
        <p className="text-[0.9375rem]/5.5 break-words text-muted-foreground">
          {exercise.hint}
        </p>
      ) : null}
      <div className="-mb-3 divide-y divide-(--outline-variant) border-t border-(--outline-variant)">
        {exercise.sets.map((set, number) => {
          const place = { stage, exercise: index, set: number }
          const timer = open && !done[number] && isTimed(exercise, number)
          return (
            <div key={number} className="flex items-center">
              <button
                type="button"
                aria-pressed={done[number]}
                aria-label={t('session.markSet', {
                  name: exercise.name,
                  number: number + 1,
                })}
                disabled={!open}
                onClick={() => onToggle(place, !done[number])}
                className="flex min-h-15 min-w-0 flex-1 items-center gap-4 py-2 text-left"
              >
                <Tick done={done[number]} />
                <b className="flex-1 font-semibold">
                  {t('session.set', { number: number + 1 })}
                </b>
                {timer ? null : (
                  <span className="text-right text-muted-foreground">
                    {setText(t, i18n.language, set)}
                  </span>
                )}
              </button>
              {timer ? (
                <StartTimer {...props} place={place}>
                  {(time) => t('session.startTimer', { time })}
                </StartTimer>
              ) : null}
            </div>
          )
        })}
      </div>
    </Block>
  )
}

/**
 * The exercises of a stage, all drawn by one rule: one set is a row and neighbours share
 * a block, several sets are a block of their own. The way on (`end`) closes the last
 * block of rows; after an exercise with sets or two columns it has its own block.
 */
export function Exercises({
  stage,
  index,
  marks,
  end,
  ...actions
}: {
  stage: PlanStage
  index: number
  marks: readonly SetMark[]
  end: ReactNode
} & Actions) {
  const columns = inColumns(stage)
  const joined = !columns && stage.exercises.at(-1)?.sets.length === 1
  const blocks: ReactNode[] = []
  let rows: ReactNode[] = []
  const flush = (closing?: ReactNode) => {
    if (rows.length > 0) {
      blocks.push(
        <Block key={blocks.length} rows actions={closing}>
          {rows}
        </Block>,
      )
    }
    rows = []
  }
  stage.exercises.forEach((exercise, position) => {
    const props: ExerciseProps = {
      ...actions,
      stage: index,
      index: position,
      exercise,
      done: exercise.sets.map((_, set) =>
        marks.some(
          (mark) =>
            mark.stage === index &&
            mark.exercise === position &&
            mark.set === set &&
            mark.done,
        ),
      ),
    }
    if (exercise.sets.length === 1) {
      rows.push(<SingleExercise key={position} {...props} />)
      return
    }
    flush()
    blocks.push(<ExerciseBlock key={blocks.length} {...props} />)
  })
  flush(joined ? end : undefined)
  return (
    <>
      <div className={cn('exercises', columns && 'lg:columns-2')}>
        {/* The gap is inside the piece that is not broken: a margin would move the top of
          the second column down. */}
        {blocks.map((block, position) => (
          <div key={position}>{block}</div>
        ))}
      </div>
      {end && !joined ? <Block actions={end} /> : null}
    </>
  )
}
