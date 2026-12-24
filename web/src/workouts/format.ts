import type { TFunction } from 'i18next'
import type {
  Dose,
  Load,
  Phase,
  PracticeDefinition,
  ProgramDefinition,
} from '@/api/generated'

/** A program's days of the week and its start date, as a form holds them. */
export interface Schedule {
  weekdays: number[]
  startDate: string
}

/** True when the days fit a program with this many workouts a week; null (a
 * practice) takes any days, at least one. */
export function scheduleFits(
  schedule: Schedule,
  workoutsPerWeek: number | null,
) {
  const count = schedule.weekdays.length
  return (
    (workoutsPerWeek === null ? count > 0 : count === workoutsPerWeek) &&
    schedule.startDate !== ''
  )
}

/** Today on this device as an ISO date, for a form's default. */
export function deviceToday(): string {
  return new Date().toLocaleDateString('sv')
}

/** ISO weekdays, 1 = Monday ... 7 = Sunday. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const

/** A weekday's short name in the language, for example "Mon" in English or "So" (Sunday) in German. */
export function weekdayName(day: number, language: string): string {
  // 1 January 2024 was a Monday.
  const date = new Date(Date.UTC(2024, 0, day))
  return new Intl.DateTimeFormat(language, {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(date)
}

/** The days of a schedule, for example "Mon, Wed, Fri". */
export function weekdaysText(
  days: readonly number[],
  language: string,
): string {
  return days.map((day) => weekdayName(day, language)).join(', ')
}

/** The text with a capital letter: some languages write days and months small. */
export function sentence(text: string, language: string): string {
  return text.charAt(0).toLocaleUpperCase(language) + text.slice(1)
}

/** The days as a line of its own: "Every day", "Mon, Wed, Fri". */
export function scheduleText(
  t: TFunction,
  language: string,
  days: readonly number[],
): string {
  return days.length === WEEKDAYS.length
    ? t('workouts.everyDay')
    : sentence(weekdaysText(days, language), language)
}

/** "Wed, December 16": a coming day with its weekday. */
export function dayText(isoDate: string, language: string): string {
  return new Intl.DateTimeFormat(language, {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/** A local date ("2026-03-02") in the language, for example "2 March 2026". */
export function dateText(isoDate: string, language: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

/** The day after a local date. */
export function nextDay(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

/** A past day in a sentence: "yesterday", "12 June", "12 June 2025". */
export function agoText(
  isoDate: string,
  today: string,
  language: string,
): string {
  if (nextDay(isoDate) === today) {
    return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(
      -1,
      'day',
    )
  }
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'long',
    year: isoDate.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/** Seconds as "40 s", "2 min" or "1 min 30 s". */
export function durationText(t: TFunction, seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  if (minutes === 0) {
    return t('workouts.load.seconds', { count: rest })
  }
  if (rest === 0) {
    return t('workouts.load.minutes', { count: minutes })
  }
  return t('workouts.load.minutesSeconds', { minutes, seconds: rest })
}

function amount(t: TFunction, dose: Dose): string | null {
  const reps =
    dose.reps_min == null
      ? null
      : dose.reps_max == null || dose.reps_max === dose.reps_min
        ? String(dose.reps_min)
        : `${dose.reps_min}–${dose.reps_max}`
  const time =
    dose.duration_seconds == null
      ? null
      : durationText(t, dose.duration_seconds)
  if (reps !== null && time !== null) {
    return t('workouts.load.repsWithin', { reps, time })
  }
  return reps ?? time
}

export interface LoadView {
  /** The big part: "3 × 10–12", "3 × 40 s"; null when only a note says it. */
  main: string | null
  /** Accent labels: weight and per side. */
  labels: string[]
  /** The program's short note, shown quieter. */
  note: string | null
  /** Rest after each set, if the program sets one. */
  rest: string | null
}

function weightText(language: string, kg: number): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(
    kg,
  )
}

function details(t: TFunction, language: string, dose: Dose): string[] {
  const labels: string[] = []
  if (dose.weight_kg != null) {
    labels.push(
      t('workouts.load.kg', { weight: weightText(language, dose.weight_kg) }),
    )
  }
  if (dose.per_side) {
    labels.push(t('workouts.load.perSide'))
  }
  return labels
}

/** An exercise's load in one phase, ready to show. */
export function loadView(t: TFunction, language: string, load: Load): LoadView {
  const once = amount(t, load)
  return {
    main: once === null ? null : `${load.sets} × ${once}`,
    labels: details(t, language, load),
    note: load.note || null,
    rest: load.rest_seconds == null ? null : durationText(t, load.rest_seconds),
  }
}

/** A warmup item's dose in one line: "10 · per side", "1 min", "half depth". */
export function doseText(t: TFunction, language: string, dose: Dose): string {
  return [amount(t, dose), ...details(t, language, dose), dose.note || null]
    .filter((part) => part !== null)
    .join(' · ')
}

export interface PhaseWeeks {
  phase: Phase
  first: number
  last: number
}

/** Program weeks each phase covers, in order. */
export function phaseWeeks(definition: ProgramDefinition): PhaseWeeks[] {
  let next = 1
  return definition.phases.map((phase) => {
    const first = next
    next += phase.weeks
    return { phase, first, last: next - 1 }
  })
}

/** A file name for a downloaded program: its name in safe characters. */
export function programFileName(name: string): string {
  const safe = name
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
  return `${safe || 'program'}.json`
}

/** Saves the program document as a JSON file the member can upload again or share. */
export function downloadProgram(
  definition: ProgramDefinition | PracticeDefinition,
): void {
  const blob = new Blob([`${JSON.stringify(definition, null, 2)}\n`], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = programFileName(definition.name)
  link.click()
  URL.revokeObjectURL(url)
}
