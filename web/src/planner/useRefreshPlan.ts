import { useRefresh } from '@/api/refresh'

/** The plan, and the lists that hear about it (a movie marked watched). */
export const useRefreshPlan = () =>
  useRefresh(['/api/v1/plan', '/api/v1/titles', '/api/v1/watchlists'])
