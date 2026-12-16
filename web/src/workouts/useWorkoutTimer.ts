import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Dose, Load } from '@/api/generated'
import { closeRestNotification, notifyRestEnded } from '@/pwa/notifications'
import {
  REST_STEP_SECONDS,
  restSeconds,
  setSteps,
  signal,
  unlockSound,
  type ActiveTimer,
} from './timer'

/** How often the shown time is refreshed. */
const TICK_MS = 250
/**
 * A rest whose end was noticed this much later than it was due happened while the
 * page was not running (the phone locked, another app in front).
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
  // When a rest ended that the member could not see or hear end: shown on return.
  const [restEndedAt, setRestEndedAt] = useState<number | null>(null)
  const setDone = useRef(onSetDone)
  useEffect(() => {
    setDone.current = onSetDone
  })

  // Back on the screen: refresh the time at once, so "ended N s ago" is current.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNow(Date.now())
        closeRestNotification()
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
      if (timer.kind === 'rest') {
        notifyRestEnded(
          t('workouts.timer.restOverTitle'),
          t('workouts.timer.restOverText'),
        )
        if (
          document.visibilityState === 'hidden' ||
          at - timer.endsAt > LATE_MS
        ) {
          setRestEndedAt(timer.endsAt)
        }
        setTimer(null)
        return
      }
      const next = timer.step + 1
      if (next < timer.steps.length) {
        setTimer({
          ...timer,
          step: next,
          endsAt: at + timer.steps[next].seconds * 1000,
        })
        return
      }
      setTimer(
        timer.rest > 0
          ? {
              kind: 'rest',
              seconds: timer.rest,
              endsAt: at + timer.rest * 1000,
            }
          : null,
      )
      setDone.current(timer.exercise, timer.set, timer.part)
    }, TICK_MS)
    return () => clearInterval(id)
  }, [timer, t])

  const begin = (next: ActiveTimer) => {
    unlockSound()
    setNow(Date.now())
    setRestEndedAt(null)
    setTimer(next)
  }

  return {
    timer,
    now,
    /** When a rest ended while the member was away from the screen; null if none. */
    restEndedAt,
    dismissRestEnded: () => setRestEndedAt(null),
    /** Rest after a set of this load. */
    startRest: (load: Load) => {
      const seconds = restSeconds(load)
      if (seconds > 0) {
        begin({ kind: 'rest', seconds, endsAt: Date.now() + seconds * 1000 })
      }
    },
    /** A timed set: its duration (each side in turn), then the rest. */
    startSet: (exercise: number, set: number, load: Load) => {
      const steps = setSteps(load)
      begin({
        kind: 'set',
        part: 'exercise',
        exercise,
        set,
        steps,
        step: 0,
        rest: restSeconds(load),
        endsAt: Date.now() + steps[0].seconds * 1000,
      })
    },
    /** A timed warmup item: its duration (each side in turn), no rest after it. */
    startWarmup: (index: number, dose: Dose) => {
      const steps = setSteps(dose)
      begin({
        kind: 'set',
        part: 'warmup',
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
      setRestEndedAt(null)
      setTimer(null)
    },
  }
}
