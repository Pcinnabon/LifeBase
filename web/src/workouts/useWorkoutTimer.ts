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

type Timers = { timer: ActiveTimer | null; ended: TimerEnded | null }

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
  const [{ timer, ended }, setTimers] = useState<Timers>({
    timer: null,
    ended: null,
  })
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
      const over = (kind: TimerEnded['kind']): Timers => ({
        timer: null,
        ended: { kind, at: timer.endsAt, unseen },
      })
      if (timer.kind === 'rest') {
        notifyTimer(t('timer.restOverTitle'), t('timer.restOverText'))
        setTimers(over('rest'))
        return
      }
      if (timer.step + 1 < timer.steps.length) {
        const following = stepOn(timer, at)
        notifyTimer(
          `${timer.name}: ${timerLabel(t, following)}`,
          clockText(following.seconds),
        )
        setTimers({ timer: following, ended: null })
        return
      }
      notifyTimer(
        t('timer.doneTitle', { name: timer.name }),
        timer.rest > 0
          ? t('timer.restStarted', { time: clockText(timer.rest) })
          : t('timer.doneText'),
      )
      setTimers(
        timer.rest > 0
          ? { timer: restFor(timer.rest, at), ended: null }
          : over('set'),
      )
      setDone.current(timer.place)
    }, TICK_MS)
    return () => clearInterval(id)
  }, [timer, t])

  const begin = (next: ActiveTimer) => {
    unlockSound()
    setNow(Date.now())
    setTimers({ timer: next, ended: null })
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
    stop: () => setTimers({ timer: null, ended: null }),
  }
}

export type WorkoutTimer = ReturnType<typeof useWorkoutTimer>
