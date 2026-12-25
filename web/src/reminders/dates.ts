import type { ReminderRepeat } from '@/api/generated'

/** The dates of a repeating reminder, by the rules of the server (services/reminders/dates.py
 * there): the page names the next ones before they come. */

const DAY = 24 * 60 * 60 * 1000
const STEP_DAYS = { daily: 1, weekly: 7, biweekly: 14 }

const parse = (day: string) => new Date(`${day}T00:00:00Z`)
const format = (date: Date) => date.toISOString().slice(0, 10)

/** How many days have passed since a day. */
export const daysSince = (day: string, today: string): number =>
  Math.round((parse(today).getTime() - parse(day).getTime()) / DAY)

/** The date so many times after the first one. The 29th to 31st become the last day of a
 * shorter month and come back in a longer one. */
export function occurrence(
  start: string,
  repeat: ReminderRepeat,
  times: number,
): string {
  const date = parse(start)
  if (repeat !== 'monthly') {
    return format(new Date(date.getTime() + times * STEP_DAYS[repeat] * DAY))
  }
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth() + times
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const day = Math.min(date.getUTCDate(), last)
  return format(new Date(Date.UTC(year, month, day)))
}

/** The nearest dates of the row that are not before `today`. */
export function upcoming(
  start: string,
  repeat: ReminderRepeat,
  today: string,
  count: number,
): string[] {
  const [from, to] = [parse(start), parse(today)]
  const passed =
    repeat === 'monthly'
      ? (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
        to.getUTCMonth() -
        from.getUTCMonth()
      : Math.ceil((to.getTime() - from.getTime()) / DAY / STEP_DAYS[repeat])
  let times = Math.max(passed, 0)
  if (occurrence(start, repeat, times) < today) times += 1
  return Array.from({ length: count }, (_, index) =>
    occurrence(start, repeat, times + index),
  )
}
