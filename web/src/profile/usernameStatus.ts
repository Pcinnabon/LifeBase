import { useEffect, useState } from 'react'
import { reportConnection } from '@/api/connection'
import { useCheckUsernameAvailability } from '@/api/generated'
import { normalizeUsername, USERNAME_PATTERN } from '@/profile/limits'
import { useOnline } from '@/pwa/online'

/** How long typing must pause before the website asks whether a nickname is free. */
export const USERNAME_CHECK_DELAY_MS = 300

export type UsernameStatus =
  | 'current'
  | 'invalid'
  | 'checking'
  | 'available'
  | 'taken'
  // The check did not get an answer: without a network, or for another reason.
  | 'offline'
  | 'failed'

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}

/** Whether a typed nickname can be taken: the format first, then the server. `recheck`
 * asks again after a check without an answer. */
export function useUsernameStatus(
  value: string,
  current: string,
): { status: UsernameStatus; recheck: () => void } {
  const username = normalizeUsername(value)
  const valid = USERNAME_PATTERN.test(username)
  const settled =
    useDebouncedValue(username, USERNAME_CHECK_DELAY_MS) === username
  const check = valid && username !== current && settled
  const availability = useCheckUsernameAvailability(
    { username },
    { query: { enabled: check, staleTime: 30_000, retry: false } },
  )
  const online = useOnline()
  const status = (): UsernameStatus => {
    if (username === current) return 'current'
    if (!valid) return 'invalid'
    if (check && availability.data) {
      return availability.data.available ? 'available' : 'taken'
    }
    if (!online) return 'offline'
    return check && availability.isError ? 'failed' : 'checking'
  }
  return {
    status: status(),
    recheck: () => {
      reportConnection()
      void availability.refetch()
    },
  }
}
