import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { closeTimerNotification, notifyTimer } from '@/pwa/notifications'
import {
  REST_STEP_SECONDS,
  clockText,
  setSteps,
  signal,
  timeLeft,
  timerLabel,
  unlockSound,
  type ActiveTimer,
  type SetPlace,
} from './timer'

/** A timer that ended: a rest, or a timed set with no rest after it. */
export interface TimerEnded {
  kind: 'rest' | 'set'
  /** When it ended, in milliseconds. */
  at: number
  /** The member could not see or hear it: the page says so when they are back. */
  unseen: boolean
}

/** How often the shown time is refreshed. */
const TICK_MS = 250
/**
 * A timer whose end was noticed this much later than it was due ended while the page
 * was not running (the phone locked, another app in front).
 */
const LATE_MS = 2000
/** The timer on the whole screen shows "00:00" this long, then gives way to the sets. */
export const OVER_MS = 2000

interface Timers {
  timer: ActiveTimer | null
  ended: TimerEnded | null
  /** The timer takes the whole screen. */
  open: boolean
  /** The time that has just run out on the whole screen: a set by its name, or a rest. */
  over: { name: string | null } | null
}

const NONE: Timers = { timer: null, ended: null, open: false, over: null }

/** The stretch of a timed set that follows the present one. */
function stepOn(timer: ActiveTimer & { kind: 'set' }, at: number) {
  const step = timer.step + 1
  const { seconds } = timer.steps[step]
  return { ...timer, step, seconds, paused: null, endsAt: at + seconds * 1000 }
}

function restFor(seconds: number, at: number): ActiveTimer {
  return { kind: 'rest', seconds, paused: null, endsAt: at + seconds * 1000 }
}

/**
 * The workout's one timer: a rest after a set, or a timed set that ticks itself off when
 * it ends (`onSetDone`) and goes straight into the rest, if the exercise has one.
 */
export function useWorkoutTimer(onSetDone: (place: SetPlace) => void) {
  const { t } = useTranslation('workouts')
  const [{ timer, ended, open, over }, setTimers] = useState(NONE)
  const [now, setNow] = useState(() => Date.now())
  const setDone = useRef(onSetDone)
  useEffect(() => {
    setDone.current = onSetDone
  })

  // Back on the screen: refresh the time at once, so "ended N s ago" is current.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNow(Date.now())
        closeTimerNotification()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  useEffect(() => {
    if (!timer || timer.paused !== null) return undefined
    const id = setInterval(() => {
      const at = Date.now()
      setNow(at)
      if (at < timer.endsAt) return
      // This timer is over: no second signal before the next one takes its place.
      clearInterval(id)
      signal()
      const unseen =
        document.visibilityState === 'hidden' || at - timer.endsAt > LATE_MS
      const finish = (next: ActiveTimer | null) =>
        setTimers((current) => ({
          timer: next,
          ended: next ? null : { kind: timer.kind, at: timer.endsAt, unseen },
          open: current.open,
          over: current.open
            ? { name: timer.kind === 'set' ? timer.name : null }
            : null,
        }))
      if (timer.kind === 'rest') {
        notifyTimer(t('timer.restOverTitle'), t('timer.restOverText'))
        finish(null)
        return
      }
      if (timer.step + 1 < timer.steps.length) {
        const following = stepOn(timer, at)
        notifyTimer(
          `${timer.name}: ${timerLabel(t, following)}`,
          clockText(following.seconds),
        )
        setTimers((current) => ({ ...current, timer: following }))
        return
      }
      notifyTimer(
        t('timer.doneTitle', { name: timer.name }),
        timer.rest > 0
          ? t('timer.restStarted', { time: clockText(timer.rest) })
          : t('timer.doneText'),
      )
      finish(timer.rest > 0 ? restFor(timer.rest, at) : null)
      setDone.current(timer.place)
    }, TICK_MS)
    return () => clearInterval(id)
  }, [timer, t])

  // The whole screen is for the time itself. A rest that follows goes on in the bar, so
  // the member can look at the exercises to come.
  useEffect(() => {
    if (!over) return undefined
    const id = setTimeout(
      () => setTimers((current) => ({ ...current, open: false, over: null })),
      OVER_MS,
    )
    return () => clearTimeout(id)
  }, [over])

  const begin = (next: ActiveTimer) => {
    unlockSound()
    setNow(Date.now())
    setTimers({ ...NONE, timer: next, open: next.kind === 'set' })
  }
  const change = (next: (timer: ActiveTimer, at: number) => ActiveTimer) => {
    const at = Date.now()
    setNow(at)
    setTimers((current) =>
      current.timer ? { ...current, timer: next(current.timer, at) } : current,
    )
  }

  return {
    timer,
    now,
    /** The last timer, once it has ended and until the next one starts. */
    ended,
    /** Whether the timer takes the whole screen: a set does, a rest only when asked. */
    open,
    /** What has just run out there. */
    over,
    setOpen: (next: boolean) =>
      setTimers((current) => ({ ...current, open: next, over: null })),
    startRest: (seconds: number) => begin(restFor(seconds, Date.now())),
    /** A timed set: its time (each side in turn), then the rest. */
    startSet: (
      place: SetPlace,
      set: { name: string; seconds: number; perSide: boolean; rest: number },
    ) => {
      const steps = setSteps(set.seconds, set.perSide)
      begin({
        kind: 'set',
        name: set.name,
        place,
        steps,
        step: 0,
        rest: set.rest,
        seconds: steps[0].seconds,
        paused: null,
        endsAt: Date.now() + steps[0].seconds * 1000,
      })
    },
    pause: () =>
      change((current, at) =>
        current.paused === null
          ? { ...current, paused: timeLeft(current, at) }
          : current,
      ),
    resume: () =>
      change((current, at) =>
        current.paused === null
          ? current
          : { ...current, endsAt: at + current.paused, paused: null },
      ),
    /** Only a rest can be made longer. */
    addRest: () =>
      change((current) =>
        current.kind === 'rest'
          ? {
              ...current,
              seconds: current.seconds + REST_STEP_SECONDS,
              endsAt: current.endsAt + REST_STEP_SECONDS * 1000,
              paused:
                current.paused === null
                  ? null
                  : current.paused + REST_STEP_SECONDS * 1000,
            }
          : current,
      ),
    /** The next stretch of a timed set at once: the work itself, or the other side. */
    skip: () =>
      change((current, at) =>
        current.kind === 'set' && current.step + 1 < current.steps.length
          ? stepOn(current, at)
          : current,
      ),
    stop: () => setTimers(NONE),
  }
}

export type WorkoutTimer = ReturnType<typeof useWorkoutTimer>
