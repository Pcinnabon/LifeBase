import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useSearchParams } from 'react-router'
import { reportConnection } from '@/api/connection'
import { getGetCurrentUserQueryKey } from '@/api/generated'
import { forgetSavedData } from '@/api/persist'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { ThemeSync } from '@/theme/ThemeSync'
import { FullScreen } from './FullScreen'
import { PendingDeletionPage } from './PendingDeletionPage'
import {
  CurrentUserContext,
  isNotSignedIn,
  SIGN_IN_ERROR_PARAM,
  useCurrentUserQuery,
} from './session'

/**
 * When the session has ended (the server no longer knows it), the data kept for the
 * member is erased: on the device and in memory. A profile still in memory (restored
 * from the device, or loaded before the session ended) is dropped and asked again, so
 * the gate sends the visitor to the welcome screen.
 */
function useForgetEndedSession(ended: boolean, hasCachedUser: boolean): void {
  const queryClient = useQueryClient()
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
}

function Loading() {
  const { t } = useTranslation()
  const online = useOnline()
  return (
    <FullScreen>
      <p className="text-center text-muted-foreground">
        {/* Without a network and nothing saved on the device, nothing can load. */}
        {online ? t('common.loading') : t('errors.network')}
      </p>
    </FullScreen>
  )
}

/**
 * Pages of the portal are for signed-in users who finished the first-visit setup.
 * Visitors go to the welcome screen, new users to onboarding, and a user whose
 * account is scheduled for deletion sees only the page that lets them cancel it.
 */
export function SessionGate() {
  const { t } = useTranslation()
  const { data: user, error, isPending, refetch } = useCurrentUserQuery()
  const [searchParams] = useSearchParams()
  const ended = isNotSignedIn(error)
  useForgetEndedSession(ended, user !== undefined)

  if (isPending || (ended && user)) {
    return <Loading />
  }
  if (!user) {
    if (ended) {
      // Keep the reason a failed Google sign-in sent back, so the welcome screen shows it.
      const signInError = searchParams.get(SIGN_IN_ERROR_PARAM)
      const search = signInError
        ? `?${new URLSearchParams({ [SIGN_IN_ERROR_PARAM]: signInError }).toString()}`
        : ''
      return <Navigate to={`/welcome${search}`} replace />
    }
    return (
      <FullScreen>
        <div className="space-y-4 text-center">
          <p role="alert">{errorMessage(t, error)}</p>
          <Button
            onClick={() => {
              // Try now, also when the app thinks it is offline.
              reportConnection()
              void refetch()
            }}
          >
            {t('common.retry')}
          </Button>
        </div>
      </FullScreen>
    )
  }
  if (user.deletion_scheduled_at) {
    return <PendingDeletionPage scheduledAt={user.deletion_scheduled_at} />
  }
  if (!user.onboarding_completed_at) {
    return <Navigate to="/onboarding" replace />
  }
  return (
    <>
      <ThemeSync theme={user.theme} />
      <CurrentUserContext value={user}>
        <Outlet />
      </CurrentUserContext>
    </>
  )
}
