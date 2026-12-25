import { pastDayText, previousDay, sentence } from '@/workouts/format'

/** A day at the beginning of a line: "Today", "Yesterday", "12 June". */
export function recentDayText(
  isoDate: string,
  today: string,
  language: string,
): string {
  const ago = isoDate === today ? 0 : isoDate === previousDay(today) ? -1 : null
  if (ago === null) return pastDayText(isoDate, today, language)
  const word = new Intl.RelativeTimeFormat(language, {
    numeric: 'auto',
  }).format(ago, 'day')
  return sentence(word, language)
}

/** "Monday". */
export function weekdayText(isoDate: string, language: string): string {
  return new Intl.DateTimeFormat(language, {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}
