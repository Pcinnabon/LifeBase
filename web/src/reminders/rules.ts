import type { ReminderResponse } from '@/api/generated'

/** Whether the kind has anything to set besides its switch. */
export function canChange({ trigger, days }: ReminderResponse): boolean {
  return trigger === 'repeating' || days !== null
}

/** The days a kind accepts. */
export function daysRange({ trigger }: ReminderResponse) {
  return trigger === 'since_last' ? { min: 1, max: 365 } : { min: 0, max: 30 }
}
