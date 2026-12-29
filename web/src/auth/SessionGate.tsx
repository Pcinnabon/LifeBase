import { useIsRestoring, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router'
import { reportConnection } from '@/api/connection'
import { getGetCurrentUserQueryKey, useSignOut } from '@/api/generated'
import { forgetSavedData } from '@/api/persist'
import { waitingRequest } from '@/assistants/pending'
import { showToast } from '@/components/toastStore'
import { useOnline } from '@/pwa/online'
import { ThemeSync } from '@/theme/ThemeSync'
import { Opening, StartFailed } from './Entry'
import {
  CurrentUserContext,
  DELETION_CANCELLED_PARAM,
  isNotSignedIn,
  SIGN_IN_ERROR_PARAM,
  useCurrentUserQuery,
  useLeavePortal,
  type WelcomeState,
} from './session'

/**
 * When the session has ended (the server no longer knows it), the data kept for the
 * member is erased: on the device and in memory. A profile still in memory (restored
 * from the device, or loaded before the session ended) is dropped and asked again, so
 * the gate sends the visitor to the welcome screen. Returns whether that has happened:
 * the visitor was a member a moment ago.
 */
function useForgetEndedSession(ended: boolean, hasCachedUser: boolean) {
  const queryClient = useQueryClient()
  const [expired, setExpired] = useState(false)
  if (ended && hasCachedUser && !expired) setExpired(true)
  useEffect(() => {
    if (!ended) return
    void forgetSavedData()
    const profileKey = getGetCurrentUserQueryKey()
    queryClient.removeQueries({
      predicate: (query) => query.queryKey[0] !== profileKey[0],
    })
    if (hasCachedUser) {
      void queryClient.resetQueries({ queryKey: profileKey })
    }
  }, [ended, hasCachedUser, queryClient])
  return expired
}

/**
 * Asking to delete the account ends its sessions, and signing in cancels it. A session
 * that is left all the same (a sign-in at the very moment of the request) ends here, and
 * the welcome screen says how to keep the account.
 */
function EndPendingSession({ scheduledAt }: { scheduledAt: string }) {
  const leave = useLeavePortal()
  const { mutate } = useSignOut({
    mutation: {
      onSettled: () => leave({ deletionScheduledAt: scheduledAt }),
    },
  })
  useEffect(() => mutate({ data: null }), [mutate])
  return <Opening />
}

/** Says once that signing in has kept an account that was going to be deleted. */
function DeletionCancelled() {
  const { t } = useTranslation()
  const state: unknown = useLocation().state
  const [params, setParams] = useSearchParams()
  const cancelled = params.has(DELETION_CANCELLED_PARAM)
  useEffect(() => {
    if (!cancelled) return
    showToast({ text: t('deletion.cancelled') })
    setParams(
      (current) => {
        current.delete(DELETION_CANCELLED_PARAM)
        return current
      },
      { replace: true, state },
    )
  }, [cancelled, setParams, state, t])
  return null
}

/**
 * Pages of the portal are for signed-in users who finished the first-visit setup.
 * Visitors go to the welcome screen and new users to onboarding.
 */
export function SessionGate() {
  const { data: user, error, isPending, refetch } = useCurrentUserQuery()
  const [searchParams] = useSearchParams()
  const state: unknown = useLocation().state
  const online = useOnline()
  // The data saved on the device is still being read: it may know the member.
  const restoring = useIsRestoring()
  const ended = isNotSignedIn(error)
  const expired = useForgetEndedSession(ended, user !== undefined)

  if (restoring || (isPending && online) || (ended && user)) {
    return <Opening />
  }
  if (!user) {
    if (ended) {
      // Keep the reason a failed Google sign-in sent back, so the welcome screen shows it.
      const signInError = searchParams.get(SIGN_IN_ERROR_PARAM)
      const search = signInError
        ? `?${new URLSearchParams({ [SIGN_IN_ERROR_PARAM]: signInError }).toString()}`
        : ''
      const why: WelcomeState = { expired }
      return <Navigate to={`/welcome${search}`} state={why} replace />
    }
    // Without a network and nothing saved on the device, nothing can load.
    return (
      <StartFailed
        onRetry={() => {
          // Try now, also when the app thinks it is offline.
          reportConnection()
          void refetch()
        }}
      />
    )
  }
  if (user.deletion_scheduled_at) {
    return <EndPendingSession scheduledAt={user.deletion_scheduled_at} />
  }
  if (!user.onboarding_completed_at) {
    // The state may hold an invitation: it opens after the first run.
    return <Navigate to="/onboarding" state={state} replace />
  }
  // Signed in on the way to connecting an assistant: go on there.
  const waiting = waitingRequest()
  if (waiting) return <Navigate to={waiting} replace />
  return (
    <>
      <ThemeSync theme={user.theme} />
      <DeletionCancelled />
      <CurrentUserContext value={user}>
        <Outlet />
      </CurrentUserContext>
    </>
  )
}
