import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Dose, Load } from '@/api/generated'
import { closeTimerNotification, notifyTimer } from '@/pwa/notifications'
import {
  REST_STEP_SECONDS,
  clockText,
  restSeconds,
  setSteps,
  signal,
  timerLabel,
  unlockSound,
  type ActiveTimer,
} from './timer'

/** A timer that ended unseen: a rest, or a timed set or item with no rest after it. */
export interface TimerEnded {
  kind: 'rest' | 'set'
  /** When it ended, in milliseconds. */
  at: number
}

/** How often the shown time is refreshed. */
const TICK_MS = 250
/**
 * A timer whose end was noticed this much later than it was due ended while the page
 * was not running (the phone locked, another app in front).
 */
const LATE_MS = 2000

/**
 * The workout's one timer: a rest after a set, or a timed set or warmup item that
 * ticks itself off when it ends (`onSetDone`) and goes straight into the rest. A load
 * with no rest (a practice item, a warmup item) has none.
 */
export function useWorkoutTimer(
  onSetDone: (
    exercise: number,
    set: number,
    part: 'exercise' | 'warmup',
  ) => void,
) {
  const { t } = useTranslation()
  const [timer, setTimer] = useState<ActiveTimer | null>(null)
  const [now, setNow] = useState(() => Date.now())
  // A rest, or a timed set with no rest after it, that the member could not see or
  // hear end: shown on return.
  const [ended, setEnded] = useState<TimerEnded | null>(null)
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
    if (!timer) {
      return undefined
    }
    const id = setInterval(() => {
      const at = Date.now()
      setNow(at)
      if (at < timer.endsAt) {
        return
      }
      // This timer is over: no second signal before the next one takes its place.
      clearInterval(id)
      signal()
      const away =
        document.visibilityState === 'hidden' || at - timer.endsAt > LATE_MS
      if (timer.kind === 'rest') {
        notifyTimer(
          t('workouts.timer.restOverTitle'),
          t('workouts.timer.restOverText'),
        )
        if (away) {
          setEnded({ kind: 'rest', at: timer.endsAt })
        }
        setTimer(null)
        return
      }
      const next = timer.step + 1
      if (next < timer.steps.length) {
        const following: ActiveTimer = {
          ...timer,
          step: next,
          endsAt: at + timer.steps[next].seconds * 1000,
        }
        notifyTimer(
          timerLabel(t, following),
          clockText(timer.steps[next].seconds),
        )
        setTimer(following)
        return
      }
      notifyTimer(
        t('workouts.timer.doneTitle', { name: timer.name }),
        timer.rest > 0
          ? t('workouts.timer.restStarted', { time: clockText(timer.rest) })
          : t('workouts.timer.doneText'),
      )
      if (timer.rest > 0) {
        setTimer({
          kind: 'rest',
          seconds: timer.rest,
          endsAt: at + timer.rest * 1000,
        })
      } else {
        if (away) {
          setEnded({ kind: 'set', at: timer.endsAt })
        }
        setTimer(null)
      }
      setDone.current(timer.exercise, timer.set, timer.part)
    }, TICK_MS)
    return () => clearInterval(id)
  }, [timer, t])

  const begin = (next: ActiveTimer) => {
    unlockSound()
    setNow(Date.now())
    setEnded(null)
    setTimer(next)
  }

  return {
    timer,
    now,
    /** A timer that ended while the member was away from the screen; null if none. */
    ended,
    dismissEnded: () => setEnded(null),
    /** Rest after a set of this load. */
    startRest: (load: Load) => {
      const seconds = restSeconds(load)
      if (seconds > 0) {
        begin({ kind: 'rest', seconds, endsAt: Date.now() + seconds * 1000 })
      }
    },
    /** A timed set: its duration (each side in turn), then the rest. */
    startSet: (exercise: number, set: number, load: Load, name: string) => {
      const steps = setSteps(load)
      begin({
        kind: 'set',
        part: 'exercise',
        name,
        exercise,
        set,
        steps,
        step: 0,
        rest: restSeconds(load),
        endsAt: Date.now() + steps[0].seconds * 1000,
      })
    },
    /** A timed warmup item: its duration (each side in turn), no rest after it. */
    startWarmup: (index: number, dose: Dose, name: string) => {
      const steps = setSteps(dose)
      begin({
        kind: 'set',
        part: 'warmup',
        name,
        exercise: index,
        set: 0,
        steps,
        step: 0,
        rest: 0,
        endsAt: Date.now() + steps[0].seconds * 1000,
      })
    },
    addRest: () =>
      setTimer((current) =>
        current?.kind === 'rest'
          ? {
              ...current,
              seconds: current.seconds + REST_STEP_SECONDS,
              endsAt: current.endsAt + REST_STEP_SECONDS * 1000,
            }
          : current,
      ),
    stop: () => {
      setEnded(null)
      setTimer(null)
    },
  }
}
