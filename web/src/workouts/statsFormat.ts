import type { StatsBucket } from '@/api/generated'

/** The periods of the weight and workout statistics, ending on the member's today. */
export const PERIODS = ['month', 'quarter', 'year', 'all'] as const

export type Period = (typeof PERIODS)[number]

/**
 * A week or a month of the statistics, by its first day: "2 Dec" for a week, "Dec 26"
 * for a month; `long` adds the year to a week ("2 Dec 2026") and spells a month out
 * ("December 2026") for a tooltip.
 */
export function partText(
  first: string,
  bucket: StatsBucket,
  language: string,
  long = false,
): string {
  const options: Intl.DateTimeFormatOptions =
    bucket === 'week'
      ? { day: 'numeric', month: 'short', ...(long ? { year: 'numeric' } : {}) }
      : long
        ? { month: 'long', year: 'numeric' }
        : { month: 'short', year: '2-digit' }
  return new Intl.DateTimeFormat(language, {
    ...options,
    timeZone: 'UTC',
  }).format(new Date(`${first}T00:00:00Z`))
}

/** A share from 0 to 1 as a whole percentage in the member's language. */
export function percentText(share: number, language: string): string {
  return new Intl.NumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(share)
}
