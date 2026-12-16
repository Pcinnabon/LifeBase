import { QueryClient } from '@tanstack/react-query'
import { reportNoConnection } from './connection'
import { ApiError } from './http'
import { SAVED_DATA_MAX_AGE } from './persist'

const MAX_RETRIES = 2

/**
 * Retry only what can succeed on a second try: network failures and server errors.
 * Client errors (4xx: not signed in, forbidden, validation) would fail again.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status < 500) {
    return false
  }
  return failureCount < MAX_RETRIES
}

export function createQueryClient(): QueryClient {
  // TanStack Query assumes it starts online and learns of changes only from the
  // browser's online and offline events; an app opened without a network says so.
  if (!(globalThis.navigator?.onLine ?? true)) reportNoConnection()
  return new QueryClient({
    defaultOptions: {
      // Without a network a query waits and keeps showing the saved data. Data stays
      // in memory as long as it is kept on the device (src/api/persist.ts).
      queries: { retry: shouldRetry, gcTime: SAVED_DATA_MAX_AGE },
      // A change made without a network fails at once with "no connection" rather
      // than waiting to be sent later without the member knowing.
      mutations: { retry: false, networkMode: 'always' },
    },
  })
}
