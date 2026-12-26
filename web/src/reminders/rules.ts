import type { ReminderResponse } from '@/api/generated'

/** The ways reminders come, and the settings show them apart: by the calendar, before the
 * date of a record, or by something that waits or has not been done for a while. */
export const RHYTHMS = ['calendar', 'date', 'event'] as const
export type Rhythm = (typeof RHYTHMS)[number]

export function rhythmOf({ trigger }: ReminderResponse): Rhythm {
  if (trigger === 'repeating') return 'calendar'
  return trigger === 'records' ? 'date' : 'event'
}

/** Whether the kind has anything to set besides its switch. */
export function canChange({ days, importance }: ReminderResponse): boolean {
  return importance !== null || days !== null
}

/** The days a kind accepts. */
export function daysRange({ trigger }: ReminderResponse) {
  return trigger === 'since_last' ? { min: 1, max: 365 } : { min: 0, max: 30 }
}
