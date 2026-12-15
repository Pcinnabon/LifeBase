import { useEffect, useRef, useState } from 'react'
import type { Load } from '@/api/generated'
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
 * The workout's one timer: a rest after a set, or a timed set that ticks itself off
 * when it ends (`onSetDone`) and goes straight into the rest. A load with no rest (a
 * practice item) has none.
 */
export function useWorkoutTimer(
  onSetDone: (exercise: number, set: number) => void,
) {
  const [timer, setTimer] = useState<ActiveTimer | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const setDone = useRef(onSetDone)
  useEffect(() => {
    setDone.current = onSetDone
  })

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
      setDone.current(timer.exercise, timer.set)
    }, TICK_MS)
    return () => clearInterval(id)
  }, [timer])

  const begin = (next: ActiveTimer) => {
    unlockSound()
    setNow(Date.now())
    setTimer(next)
  }

  return {
    timer,
    now,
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
        exercise,
        set,
        steps,
        step: 0,
        rest: restSeconds(load),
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
    stop: () => setTimer(null),
  }
}
