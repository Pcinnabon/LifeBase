import type { TFunction } from 'i18next'
import type { CalendarStatus } from '@/api/generated'

/** Reasons a missed day can get, in the order they are offered. */
export const REASONS = ['skipped_unable', 'skipped_unwilling'] as const

export type Reason = (typeof REASONS)[number]

export function isMissed(status: CalendarStatus): boolean {
  return status === 'missed' || (REASONS as readonly string[]).includes(status)
}

/** What a reason does to the statistics and the streak. */
export function reasonDetail(t: TFunction<'today'>, reason: Reason): string {
  return t(
    reason === 'skipped_unable'
      ? 'reasons.unableText'
      : 'reasons.unwillingText',
  )
}
