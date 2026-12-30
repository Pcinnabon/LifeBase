import { useRefresh } from '@/api/refresh'
import { REMINDERS_PATH } from '@/reminders/cache'

/** After any change: an errand shows on every page of the section, in the plan of the day and among the reminders. The
 * profile comes with them: the first errand turns the section on in the backend. */
export function useRefreshErrands() {
  return useRefresh([
    '/api/v1/personal',
    '/api/v1/plan',
    '/api/v1/auth/me',
    REMINDERS_PATH,
  ])
}
