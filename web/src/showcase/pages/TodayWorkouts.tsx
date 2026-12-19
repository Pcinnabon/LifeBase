import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowUp,
  ArrowDown,
  Dumbbell,
  Ellipsis,
  Flame,
  GripVertical,
  Play,
  Sunrise,
  Settings2,
} from 'lucide-react'
import { Dialog, DialogTitle, DialogContent } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { kgNumber } from '@/workouts/bodyWeight'
import { action, badge, row, WeightEntry } from './TodayCards'

const programs = ['strength', 'balance'] as const
type Program = (typeof programs)[number]
const exercises = {
  strength: ['squat', 'press', 'pull'],
  balance: ['steps', 'jumps', 'stand'],
  short: ['neck', 'arms'],
  long: ['neck', 'arms', 'bends', 'walk'],
} as const
type Session = keyof typeof exercises
const reasons = ['sick', 'busy', 'rest', 'lazy'] as const
type Reason = (typeof reasons)[number]
type Result = Reason | 'completed' | 'partial' | 'practiceDone'

// Only the demo preference survives reloads. A real account will own its order.
const orderKey = 'showcase.today.firstProgram'
function readOrder() {
  try {
    if (localStorage.getItem(orderKey) === 'balance')
      return [...programs].reverse()
  } catch {
    /* Storage may be disabled in a preview frame. */
  }
  return programs
}

export function useTodayWorkouts(
  trail: string[],
  open: (...path: string[]) => void,
  close: () => void,
  usedWeight: () => void,
  num: (id: string) => ReactNode,
) {
  const { t, i18n } = useTranslation('showcase')
  const [order, sort] = useState<readonly Program[]>(readOrder)
  const [started, start] = useState<Program>()
  const [version, choose] = useState<'short' | 'long'>()
  const [marks, mark] = useState<Partial<Record<Session, number[]>>>({})
  const [results, record] = useState<
    Partial<Record<Program | 'practice', Result>>
  >({})
  const [weight, save] = useState<number>()
  const [choosing, showChoices] = useState(false)
  const [skipping, skip] = useState(false)
  const [dragging, drag] = useState<Program>()
  function reset() {
    sort(readOrder())
    start(undefined)
    choose(undefined)
    showChoices(false)
    mark({})
    record({})
    save(undefined)
    skip(false)
    drag(undefined)
  }
  const pending = order.filter((id) => !results[id])
  const first = started ?? pending[0]
  const other = pending.find((id) => id !== first)
  const page = trail.at(-1)
  const practice = page === 'practice'
  const session = practice ? version : programs.find((id) => id === page)
  const checked = session ? (marks[session] ?? []) : []
  function launch(id: Program) {
    start(id)
    skip(false)
    open(...trail, id)
  }
  function finish(id: Program | 'practice', result: Result) {
    record({ ...results, [id]: result })
    if (started === id) start(undefined)
    skip(false)
  }
  function startButton(id: Program, hero = false) {
    return (
      <Button
        className={
          action +
          (hero
            ? ' bg-card text-on-tone-container hover:bg-card/90'
            : ' ml-auto')
        }
        variant={hero ? 'default' : 'secondary'}
        onClick={() => launch(id)}
      >
        <Play />
        {t(started === id || marks[id]?.length ? 'day.resume' : 'day.start')}
      </Button>
    )
  }
  function compact(id: Program) {
    return (
      <div data-section="workouts" className={row}>
        <span className={badge}>
          <Dumbbell />
        </span>
        <div className="min-w-28 flex-1">
          <strong>{t(`day.${id}`)}</strong>
          <p className="text-sm text-muted-foreground">{t(`day.${id}Info`)}</p>
        </div>
        {startButton(id)}
      </div>
    )
  }
  const primary = first && (
    <section data-section="workouts" className="space-y-3">
      <div className="px-5 pt-2 pb-6 @2xl:px-6">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Dumbbell size={18} />
          {num('H1.1')} {t('day.training')}
          <span className="ml-auto flex items-center gap-1">
            <Flame size={17} />
            {t('day.streak')}
          </span>
          <Button
            aria-label={t('day.skip')}
            className="size-10 @2xl:hidden"
            variant="ghost"
            aria-haspopup="dialog"
            onClick={() => skip(true)}
          >
            <Ellipsis />
          </Button>
        </div>
        <h2 className="mt-3 font-heading text-xl font-bold @2xl:text-2xl">
          {t(`day.${first}`)}
        </h2>
        <p className="mt-1 text-sm">{t(`day.${first}Info`)}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {startButton(first, true)}
          <Button
            variant="ghost"
            className="hidden h-11 @2xl:inline-flex"
            aria-haspopup="dialog"
            onClick={() => skip(true)}
          >
            {t('day.skip')}
          </Button>
        </div>
      </div>
      <Dialog open={skipping} onOpenChange={skip}>
        <DialogContent data-section="workouts" aria-describedby={undefined}>
          <DialogTitle>{t('day.reason')}</DialogTitle>
          {reasons.map((reason) => (
            <Button
              key={reason}
              variant="secondary"
              className={action}
              onClick={() => finish(first, reason)}
            >
              {t(`day.${reason}`)}
            </Button>
          ))}
          <Button variant="ghost" onClick={() => skip(false)}>
            {t('journey.cancel')}
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  )
  const routine = !results.practice && (
    <div data-section="workouts" className={row}>
      <span className={badge}>
        <Sunrise />
      </span>
      <div className="min-w-28 flex-1">
        <strong>
          {num('H1.2')} {t('day.practice')}
        </strong>
        <p className="text-sm text-muted-foreground">
          {t(version === 'long' ? 'day.long' : 'day.short')}
        </p>
      </div>
      <Button
        variant="secondary"
        className={action + ' ml-auto'}
        aria-haspopup={version ? undefined : 'dialog'}
        onClick={() => (version ? open('practice') : showChoices(true))}
      >
        {t(version ? 'day.resume' : 'day.start')}
      </Button>
      <Dialog open={choosing} onOpenChange={showChoices}>
        <DialogContent data-section="workouts" aria-describedby={undefined}>
          <DialogTitle>{t('day.practice')}</DialogTitle>
          {(['short', 'long'] as const).map((id) => (
            <Button
              key={id}
              className={action}
              variant="secondary"
              onClick={() => {
                choose(id)
                showChoices(false)
                open('practice')
              }}
            >
              {t(`day.${id}`)}
            </Button>
          ))}
        </DialogContent>
      </Dialog>
    </div>
  )
  const weighIn = weight === undefined && (
    <WeightEntry
      number={num('H1.3')}
      save={(kg) => {
        save(kg)
        usedWeight()
      }}
    />
  )
  const history = (
    <>
      {weight !== undefined && (
        <div role="status" className={row}>
          {t('day.saved', { kg: kgNumber(weight, i18n.language) })}
          <Button
            className="ml-auto"
            variant="ghost"
            onClick={() => save(undefined)}
          >
            {t('day.undo')}
          </Button>
        </div>
      )}
      {([...order, 'practice'] as const).map((id) => {
        const result = results[id]
        return (
          result && (
            <div key={id} className={row}>
              <span className="flex-1">
                {t(`day.${id}`)} · {t(`day.${result}`)}
              </span>
              <Button
                variant="ghost"
                onClick={() => record({ ...results, [id]: undefined })}
              >
                {t('day.undo')}
              </Button>
            </div>
          )
        )
      })}
    </>
  )
  function swap() {
    const next = [...order].reverse()
    sort(next)
    try {
      localStorage.setItem(orderKey, next[0] ?? 'strength')
    } catch {
      /* Keep the in-memory order when storage is disabled. */
    }
  }
  const detail = (
    <section data-section="workouts" className="grid gap-4 py-6">
      {page === 'order' ? (
        <>
          <h2 className="font-heading text-lg font-bold">
            {num('T2')} {t('day.settings')}
          </h2>
          {other && (
            <p className="text-sm text-muted-foreground">{t('day.hint')}</p>
          )}
          {pending.map((id) => (
            <div key={id}>{compact(id)}</div>
          ))}
          <h3 className="font-bold">{t('day.order')}</h3>
          <p>{t('day.drag')}</p>
          {order.map((id, index) => (
            <div key={id} data-program={id} className={row}>
              <span
                aria-hidden
                className="touch-none cursor-grab p-2 active:cursor-grabbing active:bg-tone-container"
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId)
                  drag(id)
                }}
                onPointerCancel={() => drag(undefined)}
                onPointerUp={(event) => {
                  const target = document
                    .elementFromPoint(event.clientX, event.clientY)
                    ?.closest('[data-program]')
                    ?.getAttribute('data-program')
                  if (dragging === id && target && target !== id) swap()
                  drag(undefined)
                }}
              >
                <GripVertical />
              </span>
              <strong className="flex-1">{t(`day.${id}`)}</strong>
              <Button
                variant="secondary"
                className="size-11"
                aria-label={t(index ? 'day.up' : 'day.down')}
                onClick={swap}
              >
                {index ? <ArrowUp /> : <ArrowDown />}
              </Button>
            </div>
          ))}
        </>
      ) : practice || session ? (
        <>
          <h2 className="font-heading text-lg font-bold">
            {num(practice ? 'T4' : 'T3')}{' '}
            {t(
              practice
                ? 'day.practice'
                : page === 'strength'
                  ? 'day.strength'
                  : 'day.balance',
            )}
          </h2>
          {session && (
            <>
              {exercises[session].map((key, index) => (
                <label key={key} className={row}>
                  <input
                    type="checkbox"
                    className="size-5 accent-tone"
                    checked={checked.includes(index)}
                    onChange={(event) =>
                      mark({
                        ...marks,
                        [session]: event.target.checked
                          ? [...checked, index]
                          : checked.filter((i) => i !== index),
                      })
                    }
                  />
                  {t(`day.${key}`)}
                </label>
              ))}
              <Button
                className={action}
                disabled={!checked.length}
                onClick={() => {
                  finish(
                    session === 'short' || session === 'long'
                      ? 'practice'
                      : session,
                    checked.length / exercises[session].length < 0.7
                      ? 'partial'
                      : practice
                        ? 'practiceDone'
                        : 'completed',
                  )
                  close()
                }}
              >
                {t('day.finish')} · {checked.length}/{exercises[session].length}
              </Button>
            </>
          )}
        </>
      ) : (
        <>
          <Button className={action} onClick={() => open('order')}>
            <Settings2 />
            {t('day.settings')}
          </Button>

          {routine}
          {weighIn}
          {history}
        </>
      )}
    </section>
  )
  return { primary, routine, weighIn, detail, reset }
}
