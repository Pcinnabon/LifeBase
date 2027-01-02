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

/** Russian says "the last Wednesday" by the gender of the day; English has one form. */
const genderOf = (weekday: number | undefined) =>
  weekday === 7
    ? 'neuter'
    : weekday === 3 || weekday === 5 || weekday === 6
      ? 'feminine'
      : undefined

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
    const context = genderOf(weekdays[0])
    return week === -1
      ? t('repeat.lastWeekday', { weekday, context })
      : t(NTH[week - 1], { weekday, context })
  }
  if (repeat.unit === 'month' && day) {
    return day === -1 ? t('repeat.lastDay') : t('repeat.monthDay', { day })
  }
  return repeat.unit === 'week' ? weekdaysText(weekdays, language) : ''
}

/** Every day of the week is the same as every day. */
const isDaily = ({ unit, every = 1, weekdays = [] }: ErrandRepeat) =>
  unit === 'week' && every === 1 && weekdays.length === 7

/** From Monday to Friday and no other day. */
const isWorkdays = ({ unit, every = 1, weekdays = [] }: ErrandRepeat) =>
  unit === 'week' &&
  every === 1 &&
  weekdays.length === 5 &&
  weekdays.every((day) => day <= 5)

/** How often: "every month", "every other day", "5 days after it is done". */
export function oftenText(repeat: ErrandRepeat, t: Words): string {
  const { unit, every: count = 1 } = repeat
  if (isDaily(repeat)) return t('repeat.single.day')
  if (isWorkdays(repeat)) return t('repeat.single.workdays')
  if (unit === 'day' && count === 2) return t('repeat.single.otherDay')
  return count === 1 && unit !== 'after_done'
    ? t(`repeat.single.${unit}`)
    : t(`repeat.every.${unit}`, { count })
}

/** The same in a list. The next day stands at the end of its row, so only several days of
 * a week are named. */
export function repeatShortText(
  repeat: ErrandRepeat,
  language: string,
  t: Words,
): string {
  const { unit, weekdays = [] } = repeat
  const several =
    unit === 'week' &&
    weekdays.length > 1 &&
    !isDaily(repeat) &&
    !isWorkdays(repeat)
  return [
    oftenText(repeat, t),
    several ? weekdaysText(weekdays, language) : null,
  ]
    .filter(Boolean)
    .join(', ')
}

/** A rule in words: "every month, on day 20", "5 days after it is done". */
export function repeatText(
  repeat: ErrandRepeat,
  language: string,
  t: Words,
): string {
  const { until } = repeat
  const day =
    isDaily(repeat) || isWorkdays(repeat) ? '' : whichDay(repeat, language, t)
  return [
    [oftenText(repeat, t), day].filter(Boolean).join(', '),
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

/** A few days in a line: "10, 17 and 24 January", or each with its month, or its year. */
export function daysText(days: readonly string[], language: string): string {
  const list = new Intl.ListFormat(language)
  const months = new Set(days.map((day) => day.slice(0, 7)))
  if (months.size !== 1) {
    // Days of a yearly rule differ by the year alone.
    const far = isFar(daysBetween(days[0], days[days.length - 1]))
    const text = far ? dateText : dayMonthText
    return list.format(days.map((day) => text(day, language)))
  }
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
    .formatToParts(new Date(`${days[0]}T00:00:00Z`))
    .map(({ type, value }) =>
      type === 'day'
        ? list.format(days.map((day) => String(Number(day.slice(8)))))
        : value,
    )
    .join('')
}

/** "12 June", with its year only when it is far. */
const farText = (date: string, away: number, language: string) =>
  isFar(away) ? dateText(date, language) : dayMonthText(date, language)

type When = Pick<ErrandResponse, 'date' | 'time' | 'end' | 'deadline'>

/** "10:00", or "10:00–19:00" of what lasts. */
export const hoursText = ({ time, end }: Pick<When, 'time' | 'end'>) =>
  time && end ? `${time}–${end}` : time

/** When an errand is: "today, 10:00–11:30", "Sun, 27 December", "by 30 December". With
 * `full` the day of the week is written out. */
export function whenText(
  { date, time, end, deadline }: When,
  today: string,
  language: string,
  t: Words,
  full = false,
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
          : full
            ? fullDayText(date, language)
            : dayText(date, language)
  const at = [day, hoursText({ time, end })].filter(Boolean).join(', ')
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

/** The day over a block of a list, with its date apart: "Tomorrow" and "Wed, 30 Dec",
 * "Thursday" and "31 Dec". */
export function headingOf(
  date: string,
  today: string,
  language: string,
  t: Words,
): { title: string; note: string } {
  const away = daysBetween(today, date)
  const text = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(language, { ...options, timeZone: 'UTC' })
      .format(new Date(`${date}T00:00:00Z`))
      // "30 dec.", as Russian shortens it, reads better without the dot.
      .replace(/\.$/, '')
  const short = { day: 'numeric', month: 'short' } as const
  if (away === 1) {
    return {
      title: sentence(t('when.tomorrow'), language),
      note: text({ ...short, weekday: 'short' }),
    }
  }
  return {
    title: sentence(text({ weekday: 'long' }), language),
    note: text(isFar(away) ? { ...short, year: 'numeric' } : short),
  }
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
