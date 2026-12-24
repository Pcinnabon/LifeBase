import type { TFunction } from 'i18next'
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

/** The place of a set in a workout: its stage, its exercise there and its number. */
export interface SetPlace {
  stage: number
  exercise: number
  set: number
}

/**
 * The single running timer of a workout: a rest after a set, or a timed set. It keeps
 * the moment it ends rather than counting ticks, so a throttled background tab still
 * shows the right time. A paused one keeps what is left instead.
 */
export type ActiveTimer = {
  endsAt: number
  /** The length of the present stretch, in seconds. */
  seconds: number
  /** Milliseconds that were left when it was paused; null while it runs. */
  paused: number | null
} & (
  | { kind: 'rest' }
  | {
      kind: 'set'
      /** The exercise's name, for the timer and notifications. */
      name: string
      place: SetPlace
      steps: TimerStep[]
      step: number
      /** Rest after this set, once it is done; 0 for none. */
      rest: number
    }
)

/**
 * The stretches of one timed set: a pause to get into position, then the work, or
 * both sides with a pause between.
 */
export function setSteps(seconds: number, perSide: boolean): TimerStep[] {
  const prepare: TimerStep = {
    kind: 'prepare',
    seconds: PREPARE_SECONDS,
    side: null,
  }
  if (!perSide) return [prepare, { kind: 'work', seconds, side: null }]
  return [
    prepare,
    { kind: 'work', seconds, side: 1 },
    { kind: 'switch', seconds: SWITCH_SECONDS, side: null },
    { kind: 'work', seconds, side: 2 },
  ]
}

/** What a timer is counting now: "Rest", "Get ready", "Plank", "Left side · 1 / 2". */
export function timerLabel(
  t: TFunction<'workouts'>,
  timer: ActiveTimer,
): string {
  if (timer.kind === 'rest') return t('timer.rest')
  const step = timer.steps[timer.step]
  if (step.kind === 'prepare') return t('timer.prepare')
  if (step.kind === 'switch') return t('timer.switch')
  if (step.side === null) return timer.name
  return t(step.side === 1 ? 'timer.left' : 'timer.right')
}

/** Milliseconds left, never below zero. */
export function timeLeft(timer: ActiveTimer, now: number): number {
  return Math.max(0, timer.paused ?? timer.endsAt - now)
}

/** Which part of the present stretch has passed, from 0 to 1. */
export function elapsedShare(timer: ActiveTimer, now: number): number {
  const total = timer.seconds * 1000
  return total === 0 ? 1 : Math.min(1, 1 - timeLeft(timer, now) / total)
}

/** "01:05" for 65 seconds. */
export function clockText(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  return [minutes, seconds % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':')
}

/** The time a running timer shows: whole seconds, rounded up. */
export function timerText(timer: ActiveTimer, now: number): string {
  return clockText(Math.ceil(timeLeft(timer, now) / 1000))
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
