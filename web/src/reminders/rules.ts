import type { ReminderResponse } from '@/api/generated'

/** The two ways reminders come, and the settings show them apart: by the calendar, or by
 * what was done, where every new fact starts the count again. */
export const RHYTHMS = ['calendar', 'event'] as const

export function rhythmOf({ trigger }: ReminderResponse) {
  return trigger === 'repeating' ? 'calendar' : 'event'
}

/** Whether the kind has anything to set besides its switch. */
export function canChange({ trigger, days }: ReminderResponse): boolean {
  return trigger === 'repeating' || days !== null
}

/** The days a kind accepts. */
export function daysRange({ trigger }: ReminderResponse) {
  return trigger === 'since_last' ? { min: 1, max: 365 } : { min: 0, max: 30 }
}
