import { useRefresh } from '@/api/refresh'

/** The address of everything about reminders. A section adds it to what it refetches
 * after a change that a reminder waits for. */
export const REMINDERS_PATH = '/api/v1/reminders'

export const useRefreshReminders = () => useRefresh([REMINDERS_PATH])
