import type { StatsBucket } from '@/api/generated'

/** The periods of the statistics of workouts and weights, ending on the member's today. */
export const PERIODS = ['month', 'quarter', 'year', 'all'] as const

export type Period = (typeof PERIODS)[number]

export function isPeriod(value: string | null): value is Period {
  return PERIODS.some((period) => period === value)
}

/**
 * A part of the statistics by its first day: "2 Dec" for a day, "Dec" for a month;
 * `long` adds the year for a tooltip.
 */
export function partText(
  first: string,
  bucket: StatsBucket,
  language: string,
  long = false,
): string {
  const options: Intl.DateTimeFormatOptions = {
    ...(bucket === 'month' ? {} : { day: 'numeric' }),
    month: long ? 'long' : 'short',
    ...(long ? { year: 'numeric' } : {}),
  }
  return new Intl.DateTimeFormat(language, {
    ...options,
    timeZone: 'UTC',
  }).format(new Date(`${first}T00:00:00Z`))
}

/** "25 May – 24 June", with the years when they differ. */
export function rangeText(
  first: string,
  last: string,
  language: string,
): string {
  const year = first.slice(0, 4) !== last.slice(0, 4)
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: year ? 'short' : 'long',
    ...(year ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).formatRange(new Date(`${first}T00:00:00Z`), new Date(`${last}T00:00:00Z`))
}

/** A share from 0 to 1 as a whole percentage in the member's language. */
export function percentText(share: number, language: string): string {
  return new Intl.NumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(share)
}
