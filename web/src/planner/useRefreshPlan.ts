import { useRefresh } from '@/api/refresh'
import { REMINDERS_PATH } from '@/reminders/cache'

/** The plan, and what hears about it: the watchlists of a movie marked watched, the section
 * Errands with its reminders, and the profile, since the first errand turns that section on. */
export const useRefreshPlan = () =>
  useRefresh([
    '/api/v1/plan',
    '/api/v1/titles',
    '/api/v1/watchlists',
    '/api/v1/personal',
    '/api/v1/auth/me',
    REMINDERS_PATH,
  ])
