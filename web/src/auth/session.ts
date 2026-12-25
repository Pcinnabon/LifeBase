import { markFirstVisit } from '@/pages/HomeVisit'
import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext } from 'react'
import { useNavigate } from 'react-router'
import {
  getGetCurrentUserQueryKey,
  getListOpenRemindersQueryKey,
  getListRemindersQueryKey,
  useGetCurrentUser,
  useSignOut,
  useUpdateCurrentUser,
  type UserResponse,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { announceSignOut, forgetSavedData } from '@/api/persist'

/** Query parameter the backend adds when Google sign-in fails (the error code). */
export const SIGN_IN_ERROR_PARAM = 'sign_in_error'

/** Query parameter the backend adds when signing in cancelled the account's deletion. */
export const DELETION_CANCELLED_PARAM = 'deletion_cancelled'

/** Address that starts Google sign-in: a full page navigation, not an API call. */
export const GOOGLE_SIGN_IN_URL = '/api/v1/auth/google/start'

/** The signed-in user's profile; fails with 401 for visitors. */
export function useCurrentUserQuery() {
  return useGetCurrentUser({ query: { retry: false, staleTime: 60_000 } })
}

/**
 * The signed-in user, provided by SessionGate. Pages get it from the gate rather than
 * from the query, so they never render without a user: when the cache is cleared
 * (sign-out, deletion) the gate stops rendering them first.
 */
export const CurrentUserContext = createContext<UserResponse | null>(null)

/** The profile inside pages that SessionGate lets through. */
export function useCurrentUser(): UserResponse {
  const user = useContext(CurrentUserContext)
  if (!user) {
    throw new Error('useCurrentUser must be used inside SessionGate')
  }
  return user
}

export function isNotSignedIn(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401
}

/** Keeps every page in step after the profile changes. */
export function useStoreProfile(): (user: UserResponse) => void {
  const queryClient = useQueryClient()
  return (user) => {
    queryClient.setQueryData(getGetCurrentUserQueryKey(), user)
    // They follow the enabled sections and the member's day.
    for (const queryKey of [
      getListRemindersQueryKey(),
      getListOpenRemindersQueryKey(),
    ]) {
      void queryClient.invalidateQueries({ queryKey })
    }
  }
}

/** Saves profile changes and updates the cached profile. */
export function useSaveProfile() {
  const store = useStoreProfile()
  return useUpdateCurrentUser({ mutation: { onSuccess: store } })
}

/**
 * Forgets everything cached for this user (in memory, on the device and in the other
 * tabs) and opens the welcome screen.
 * `state` is passed to the welcome screen (for example the deletion date).
 */
export function useLeavePortal(): (state?: WelcomeState) => void {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return (state) => {
    markFirstVisit(undefined)
    queryClient.clear()
    void forgetSavedData()
    announceSignOut()
    void navigate('/welcome', { replace: true, state })
  }
}

/** What the welcome screen may be told by the page that sent the user there. */
export interface WelcomeState {
  deletionScheduledAt?: string
  /** The session has ended by itself. */
  expired?: boolean
}

/** Signs out; the welcome screen opens even if the server could not be reached. */
export function useSignOutAndLeave() {
  const leave = useLeavePortal()
  return useSignOut({ mutation: { onSettled: () => leave() } })
}

/** A date in the user's language, e.g. "February 1, 2026". */
export function formatLongDate(language: string, iso: string): string {
  return new Intl.DateTimeFormat(language, { dateStyle: 'long' }).format(
    new Date(iso),
  )
}
