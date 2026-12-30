import { useRefresh } from '@/api/refresh'
import { REMINDERS_PATH } from '@/reminders/cache'

/** After any change: what is at home shows on every page of the section. The profile comes
 * with it: the first record turns the section on in the backend. */
export function useRefreshStorage() {
  return useRefresh([
    '/api/v1/storage',
    '/api/v1/auth/me',
    REMINDERS_PATH,
    // The menu and the trip to the shop are items of the plan of the day.
    '/api/v1/plan',
  ])
}
