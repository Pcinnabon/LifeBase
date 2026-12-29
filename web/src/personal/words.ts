import type { TFunction } from 'i18next'
import type { ErrandRepeat, ErrandResponse } from '@/api/generated'
import {
  dateText,
  dayMonthText,
  dayText,
  fullDayText,
  sentence,
  weekdayName,
  weekdaysText,
} from '@/workouts/format'

type Words = TFunction<'personal'>

const NTH = [
  'repeat.nth.1',
  'repeat.nth.2',
  'repeat.nth.3',
  'repeat.nth.4',
] as const

/** The month of a rule in the case a day needs: "15 March". The year does not show. */
const monthDayText = (month: number, day: number, language: string) =>
  dayMonthText(
    `2024-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    language,
  )

function whichDay(repeat: ErrandRepeat, language: string, t: Words): string {
  const { month_day: day, week, weekdays = [], month } = repeat
  if (repeat.unit === 'year' && month && day) {
    return day === -1 ? t('repeat.lastDay') : monthDayText(month, day, language)
  }
  if (week) {
    const weekday = weekdaysText(weekdays, language)
    return week === -1
      ? t('repeat.lastWeekday', { weekday })
      : t(NTH[week - 1], { weekday })
  }
  if (repeat.unit === 'month' && day) {
    return day === -1 ? t('repeat.lastDay') : t('repeat.monthDay', { day })
  }
  return repeat.unit === 'week' ? weekdaysText(weekdays, language) : ''
}

/** A rule in words: "every month, on day 20", "5 days after it is done". */
export function repeatText(
  repeat: ErrandRepeat,
  language: string,
  t: Words,
): string {
  const { unit, every: count = 1, weekdays = [], until } = repeat
  const daily = unit === 'week' && count === 1 && weekdays.length === 7
  const often = daily
    ? t('repeat.single.day')
    : count === 1 && unit !== 'after_done'
      ? t(`repeat.single.${unit}`)
      : t(`repeat.every.${unit}`, { count })
  const day = daily ? '' : whichDay(repeat, language, t)
  return [
    [often, day].filter(Boolean).join(', '),
    until ? t('repeat.until', { day: dayMonthText(until, language) }) : null,
  ]
    .filter(Boolean)
    .join(' ')
}

/** How many days are between two local dates. */
const daysBetween = (from: string, to: string) =>
  (Date.parse(to) - Date.parse(from)) / 86_400_000

/** Far enough for its year to matter: around New Year the next days need none. */
const isFar = (away: number) => Math.abs(away) > 300

/** "12 June", with its year only when it is far. */
const farText = (date: string, away: number, language: string) =>
  isFar(away) ? dateText(date, language) : dayMonthText(date, language)

type When = Pick<ErrandResponse, 'date' | 'time' | 'deadline'>

/** When an errand is: "today, 10:00", "Sun, 27 December", "by 30 December". */
export function whenText(
  { date, time, deadline }: When,
  today: string,
  language: string,
  t: Words,
): string {
  if (!date) return t('when.someday')
  const away = daysBetween(today, date)
  const day =
    away === 0
      ? t('when.today')
      : away === 1
        ? t('when.tomorrow')
        : away < 0 || isFar(away)
          ? farText(date, away, language)
          : dayText(date, language)
  const at = [day, time].filter(Boolean).join(', ')
  return deadline ? t('when.by', { day: at }) : at
}

/** The day at the end of a row: "yesterday", "today", "Thu", "6 January". */
export function shortDayText(
  date: string,
  today: string,
  language: string,
  t: Words,
): string {
  const away = daysBetween(today, date)
  if (away === 0) return t('when.today')
  if (away === 1) return t('when.tomorrow')
  if (away === -1) return t('when.yesterday')
  if (away > 1 && away < 7) return weekdayName(weekdayOf(date), language)
  return farText(date, away, language)
}

/** The day over a block of a list: "Tomorrow", "Thursday" with its date apart, and only
 * the date further on. */
export function headingOf(
  date: string,
  today: string,
  language: string,
  t: Words,
): { title: string; note?: string } {
  const away = daysBetween(today, date)
  const full = sentence(fullDayText(date, language), language)
  if (away === 1)
    return { title: sentence(t('when.tomorrow'), language), note: full }
  if (away > 1 && away < 7) {
    const weekday = new Intl.DateTimeFormat(language, {
      weekday: 'long',
      timeZone: 'UTC',
    }).format(new Date(`${date}T00:00:00Z`))
    return {
      title: sentence(weekday, language),
      note: dayMonthText(date, language),
    }
  }
  return { title: isFar(away) ? dateText(date, language) : full }
}

/** The day of the week of a local date, 1 = Monday. */
export const weekdayOf = (day: string): number =>
  new Date(`${day}T00:00:00Z`).getUTCDay() || 7

/** The member's day of a moment the server gives in UTC. */
export const dayIn = (instant: string, timezone: string | null): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone ?? 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(instant))

/** Who is concerned besides the member: "Kate does it", "from Ann". */
export function whoText(
  { person, owner, accepted, declined_by: declined }: ErrandResponse,
  t: Words,
): string | null {
  if (declined) return t('who.declined', { name: declined.display_name })
  if (owner) return t('who.from', { name: owner.display_name })
  return person
    ? t(accepted ? 'who.accepted' : 'who.waiting', {
        name: person.display_name,
      })
    : null
}
