import { downloadText } from '@/lib/download'
import type { TFunction } from 'i18next'
import type { ProgramDocument } from '@/api/generated'

/** Today in an IANA time zone as an ISO date: the member's "today", as the API counts it. */
export function todayIn(timezone: string | null): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone ?? 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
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

/** "14 June": a day without its year. */
export function dayMonthText(isoDate: string, language: string): string {
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/** "Wednesday, June 16". */
export function fullDayText(isoDate: string, language: string): string {
  return new Intl.DateTimeFormat(language, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/** The day after a local date. */
export function nextDay(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

/** The day before a local date. */
export function previousDay(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() - 1)
  return date.toISOString().slice(0, 10)
}

/** A past day: "12 June", with its year when that is not this one. */
export function pastDayText(
  isoDate: string,
  today: string,
  language: string,
): string {
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'long',
    year: isoDate.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/** A past day in a sentence: "yesterday", "12 June", "12 June 2025". */
export function agoText(
  isoDate: string,
  today: string,
  language: string,
): string {
  return nextDay(isoDate) === today
    ? new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(
        -1,
        'day',
      )
    : pastDayText(isoDate, today, language)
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

/** What an empty field of the document holds: a file is easier to read without them. */
function isEmpty(key: string, value: unknown): boolean {
  return (
    value === null ||
    value === '' ||
    (key === 'count' && value === 1) ||
    (key === 'required' ? value === true : value === false)
  )
}

/** The program as the text of a file, without the fields left empty. */
export function programJson(document: ProgramDocument): string {
  return `${JSON.stringify(
    document,
    (key, value: unknown) => (isEmpty(key, value) ? undefined : value),
    2,
  )}\n`
}

/** Saves a program as a JSON file the member can load again or share. */
export function downloadProgram(program: ProgramDocument): void {
  downloadText(
    programFileName(program.name),
    programJson(program),
    'application/json',
  )
}
