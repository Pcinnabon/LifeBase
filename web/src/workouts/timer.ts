import type { TFunction } from 'i18next'
import type { Dose, Load } from '@/api/generated'

/** Rest after a set when the program sets none, in seconds. */
export const DEFAULT_REST_SECONDS = 90
/** How much "+30 s" adds to a rest. */
export const REST_STEP_SECONDS = 30
/** The pause to switch sides in a timed set done on each side. */
export const SWITCH_SECONDS = 5
/** The pause to get into position before a timed set starts. */
export const PREPARE_SECONDS = 5
/**
 * Loudness of the signal (0-1): about 10 dB above the first 0.26, which sounds about
 * twice as loud, and below 1, so the tone does not clip.
 */
export const SIGNAL_VOLUME = 0.8
/**
 * How long the signal vibrates, in milliseconds. Chrome on Android hands
 * `navigator.vibrate` to Android without saying what the vibration is for, and
 * Android counts such a vibration of up to one second as touch feedback: with touch
 * vibration turned off in the phone's settings (a common choice) it is dropped. A
 * longer one counts as media vibration, which phones keep on, so the signal is one
 * buzz a little over a second rather than short pulses.
 */
export const SIGNAL_VIBRATION_MS = 1200

/**
 * One stretch of a timed set: getting into position, work (on a side, if per side)
 * or switching sides.
 */
export interface TimerStep {
  kind: 'prepare' | 'work' | 'switch'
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
      /** A set of an exercise (or a practice item), or a warmup item. */
      part: 'exercise' | 'warmup'
      /** The exercise's or item's name, for the timer bar and notifications. */
      name: string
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

/**
 * The stretches of one timed set: a pause to get into position, then the work, or
 * both sides with a pause between.
 */
export function setSteps(load: Dose): TimerStep[] {
  const seconds = load.duration_seconds ?? 0
  const prepare: TimerStep = {
    kind: 'prepare',
    seconds: PREPARE_SECONDS,
    side: null,
  }
  if (!load.per_side) {
    return [prepare, { kind: 'work', seconds, side: null }]
  }
  return [
    prepare,
    { kind: 'work', seconds, side: 1 },
    { kind: 'switch', seconds: SWITCH_SECONDS, side: null },
    { kind: 'work', seconds, side: 2 },
  ]
}

/** What a timer is counting now: "Rest", "Get ready: Plank", "Plank, side 2"... */
export function timerLabel(t: TFunction, timer: ActiveTimer): string {
  if (timer.kind === 'rest') {
    return t('workouts.timer.rest')
  }
  const step = timer.steps[timer.step]
  if (step.kind === 'prepare') {
    return t('workouts.timer.prepare', { name: timer.name })
  }
  if (step.kind === 'switch') {
    return t('workouts.timer.switch')
  }
  return step.side === null
    ? timer.name
    : t('workouts.timer.side', { name: timer.name, side: step.side })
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
    navigator.vibrate(SIGNAL_VIBRATION_MS)
  }
  if (audio === null) {
    return
  }
  const oscillator = audio.createOscillator()
  const gain = audio.createGain()
  oscillator.frequency.value = 880
  gain.gain.value = SIGNAL_VOLUME
  oscillator.connect(gain).connect(audio.destination)
  oscillator.start()
  oscillator.stop(audio.currentTime + 0.4)
}
