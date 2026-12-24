/** The load of an exercise as it is typed: a row of texts for each set. */
import type { PlanSet } from '@/api/generated'
import { MAX_KG, MAX_REPS, MAX_REST_SECONDS, MAX_SECONDS } from '../limits'
import { clockText } from '../timer'
import type { LoadDraft } from './draft'

/** One set as typed. Zero repetitions or seconds mean "to failure", zero kilograms "no
 * weight"; an empty field is a mistake. */
export interface SetText {
  reps: string
  time: string
  weight: string
  /** What the fields do not show and a set keeps until its load is changed. */
  source: PlanSet | null
}

export interface LoadText {
  /** Every set of an exercise has a time, or every one has repetitions. */
  timed: boolean
  perSide: boolean
  rest: string
  sets: SetText[]
}

export const NO_TIME = '00:00'
const NEW_SET: SetText = {
  reps: '0',
  time: NO_TIME,
  weight: '0',
  source: null,
}

/** A new exercise starts with one set to failure without a weight. */
export const NEW_LOAD: LoadText = {
  timed: false,
  perSide: false,
  rest: NO_TIME,
  sets: [NEW_SET],
}

/** Digits typed into a time field push the earlier ones to the left, like on a
 * microwave: 4, 5 make "00:45". */
export function timeInput(text: string): string {
  const digits = text.replace(/\D/g, '').replace(/^0+/, '').slice(0, 5)
  const padded = digits.padStart(4, '0')
  return `${padded.slice(0, -2)}:${padded.slice(-2)}`
}

export function secondsOf(time: string): number {
  const [minutes, seconds] = time.split(':').map(Number)
  return minutes * 60 + seconds
}

function repsText({ reps, reps_max: most, to_failure }: PlanSet): string {
  if (reps) return most && most !== reps ? `${reps}–${most}` : String(reps)
  return to_failure ? '0' : ''
}

export function loadText({ perSide, rest, sets }: LoadDraft): LoadText {
  const timed = sets.some((set) => set.duration_seconds)
  return {
    timed,
    perSide,
    rest: clockText(rest),
    sets:
      sets.length > 0
        ? sets.map((set) => ({
            reps: timed ? '0' : repsText(set),
            time: clockText(set.duration_seconds ?? 0),
            weight: String(set.weight_kg ?? 0),
            source: set,
          }))
        : [{ ...NEW_SET, reps: '' }],
  }
}

/** Repetitions: "12", or a range "8–12" with any dash. */
function parseReps(text: string): [low: number, high: number] | null {
  const match = /^(\d+)(?:\s*[-–—]\s*(\d+))?$/.exec(text.trim())
  if (!match) return null
  const low = Number(match[1])
  const high = match[2] === undefined ? low : Number(match[2])
  return low <= high && high <= MAX_REPS && (low > 0 || high === 0)
    ? [low, high]
    : null
}

function parseWeight(text: string): number | null {
  const weight = text.trim() ? Number(text.trim().replace(',', '.')) : 0
  return weight >= 0 && weight <= MAX_KG ? Math.round(weight * 100) / 100 : null
}

/** What is wrong with a set: the field to correct. */
export function wrongField(
  set: SetText,
  timed: boolean,
): 'load' | 'weight' | null {
  const load = timed
    ? secondsOf(set.time) <= MAX_SECONDS
    : parseReps(set.reps) !== null
  if (!load) return 'load'
  return parseWeight(set.weight) === null ? 'weight' : null
}

export function isRestValid(rest: string): boolean {
  return secondsOf(rest) <= MAX_REST_SECONDS
}

export function isLoadValid({ timed, rest, sets }: LoadText): boolean {
  return isRestValid(rest) && sets.every((set) => !wrongField(set, timed))
}

function setOf(set: SetText, timed: boolean): PlanSet {
  const [reps, most] = timed ? [0, 0] : (parseReps(set.reps) ?? [0, 0])
  const seconds = timed ? secondsOf(set.time) : 0
  const { source } = set
  // "10 or more, to failure": kept while the numbers are.
  const failure =
    !!source?.to_failure &&
    (source.reps ?? 0) === reps &&
    (source.duration_seconds ?? 0) === seconds
  return {
    reps: reps || null,
    reps_max: most > reps ? most : null,
    duration_seconds: seconds || null,
    to_failure: failure || (!reps && !seconds),
    weight_kg: parseWeight(set.weight) || null,
    note: source?.note ?? '',
  }
}

/** The load to save; only for a valid text. */
export function loadOfText(text: LoadText): LoadDraft {
  return {
    perSide: text.perSide,
    rest: secondsOf(text.rest),
    sets: text.sets.map((set) => setOf(set, text.timed)),
  }
}

/** One more set: it repeats the last one. */
export function addSet(text: LoadText): LoadText {
  return { ...text, sets: [...text.sets, text.sets.at(-1) ?? NEW_SET] }
}
