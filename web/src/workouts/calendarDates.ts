/** Calendar arithmetic on ISO dates ("2026-03-04") and months ("2026-03"), in UTC. */

function toDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`)
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function addDays(isoDate: string, days: number): string {
  const date = toDate(isoDate)
  date.setUTCDate(date.getUTCDate() + days)
  return toIso(date)
}

/** "2026-03" for "2026-03-04". */
export function monthOf(isoDate: string): string {
  return isoDate.slice(0, 7)
}

export function isMonth(value: string | null): value is string {
  return value !== null && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

export function shiftMonth(month: string, delta: number): string {
  const [year, number] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year, number - 1 + delta, 1))
  return toIso(date).slice(0, 7)
}

/** ISO weekday: 1 = Monday ... 7 = Sunday. */
export function isoWeekday(isoDate: string): number {
  return toDate(isoDate).getUTCDay() || 7
}

/** The days of the weeks (Monday first) that cover a month, in order. */
export function monthDays(month: string): string[] {
  const first = `${month}-01`
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1)
  const start = addDays(first, 1 - isoWeekday(first))
  const end = addDays(last, 7 - isoWeekday(last))
  const days: string[] = []
  for (let day = start; day <= end; day = addDays(day, 1)) {
    days.push(day)
  }
  return days
}

/** Splits days into weeks of seven. */
export function weeksOf(days: string[]): string[][] {
  const weeks: string[][] = []
  for (let index = 0; index < days.length; index += 7) {
    weeks.push(days.slice(index, index + 7))
  }
  return weeks
}

/** "March 2026" in the language. */
export function monthTitle(month: string, language: string): string {
  return new Intl.DateTimeFormat(language, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(toDate(`${month}-01`))
}

/** The day of the month, "4". */
export function dayNumber(isoDate: string): number {
  return toDate(isoDate).getUTCDate()
}
