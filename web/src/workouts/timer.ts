import type { Load } from '@/api/generated'

/** Rest after a set when the program sets none, in seconds. */
export const DEFAULT_REST_SECONDS = 90
/** How much "+30 s" adds to a rest. */
export const REST_STEP_SECONDS = 30
/** The pause to switch sides in a timed set done on each side. */
export const SWITCH_SECONDS = 5

/** One stretch of a timed set: work (on a side, if per side) or switching sides. */
export interface TimerStep {
  kind: 'work' | 'switch'
  seconds: number
  /** 1 or 2 for a set done on each side; null otherwise. */
  side: 1 | 2 | null
}

/**
 * The single running timer of a workout: a rest after a set, or a timed set. It keeps
 * the moment it ends rather than counting ticks, so a throttled background tab still
 * shows the right time.
 */
export type ActiveTimer =
  | { kind: 'rest'; endsAt: number; seconds: number }
  | {
      kind: 'set'
      exercise: number
      set: number
      steps: TimerStep[]
      step: number
      endsAt: number
      /** Rest after this set, once it is done. */
      rest: number
    }

/** Rest after a set of this load. */
export function restSeconds(load: Load): number {
  return load.rest_seconds ?? DEFAULT_REST_SECONDS
}

/** The stretches of one timed set: one, or both sides with a pause between. */
export function setSteps(load: Load): TimerStep[] {
  const seconds = load.duration_seconds ?? 0
  if (!load.per_side) {
    return [{ kind: 'work', seconds, side: null }]
  }
  return [
    { kind: 'work', seconds, side: 1 },
    { kind: 'switch', seconds: SWITCH_SECONDS, side: null },
    { kind: 'work', seconds, side: 2 },
  ]
}

/** Seconds left, rounded up, never below zero. */
export function secondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000))
}

/** "1:05" for 65 seconds. */
export function clockText(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

let audio: AudioContext | null = null

/**
 * Prepares sound. Browsers allow sound only after a tap, so this is called from the
 * tap that starts a timer; later signals can then sound on their own.
 */
export function unlockSound(): void {
  if (audio === null && typeof AudioContext !== 'undefined') {
    audio = new AudioContext()
  }
  void audio?.resume()
}

/** A short beep and a vibration, where the device can do them. */
export function signal(): void {
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate([200, 100, 200])
  }
  if (audio === null) {
    return
  }
  const oscillator = audio.createOscillator()
  const gain = audio.createGain()
  oscillator.frequency.value = 880
  gain.gain.value = 0.2
  oscillator.connect(gain).connect(audio.destination)
  oscillator.start()
  oscillator.stop(audio.currentTime + 0.4)
}
