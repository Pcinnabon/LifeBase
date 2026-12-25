import type { TFunction } from 'i18next'

/** "19:30" as minutes from midnight; "24:00" is the end of the day. */
export function minutesOf(clock: string): number {
  const [hours, minutes] = clock.split(':').map(Number)
  return hours * 60 + minutes
}

export function clockText(minutes: number): string {
  const at = Math.max(0, Math.min(minutes, 24 * 60))
  return [Math.floor(at / 60), at % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':')
}

/** "1 h 20 min", "45 min". */
export function lengthText(t: TFunction<'planner'>, minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return t('length.minutes', { count: rest })
  if (rest === 0) return t('length.hours', { count: hours })
  return t('length.both', { hours, minutes: rest })
}
