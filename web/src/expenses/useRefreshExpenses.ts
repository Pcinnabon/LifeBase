import { useRefresh } from '@/api/refresh'
import { REMINDERS_PATH } from '@/reminders/cache'

/** After any change: a purchase shows on every page of the section. The profile comes with
 * them: the first record turns the section on in the backend. */
export function useRefreshExpenses() {
  return useRefresh(['/api/v1/expenses', '/api/v1/auth/me', REMINDERS_PATH])
}
