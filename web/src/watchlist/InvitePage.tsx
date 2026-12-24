import { Navigate, useLocation, useParams } from 'react-router'
import { reportConnection } from '@/api/connection'
import { Opening, StartFailed } from '@/auth/Entry'
import { isNotSignedIn, useCurrentUserQuery } from '@/auth/session'
import { WelcomeContent } from '@/auth/WelcomePage'
import { useOnline } from '@/pwa/online'
import type { InviteState } from './InviteDialog'

/**
 * The address an invite link opens (`/invite/<token>`). A visitor signs in first: Google
 * sign-in keeps the token and brings them back here (a new person in the invite
 * registration mode has joined by then and lands on Today). For a signed-in user the
 * invitation is a dialog over Today (InviteDialog).
 */
export function InvitePage() {
  const { token = '' } = useParams()
  const { search } = useLocation()
  const online = useOnline()
  const { data: user, error, isPending, refetch } = useCurrentUserQuery()
  if (isPending && online) return <Opening />
  if (user) {
    const state: InviteState = { invite: token }
    return <Navigate to={{ pathname: '/', search }} state={state} replace />
  }
  if (isNotSignedIn(error)) return <WelcomeContent invite={token} />
  return (
    <StartFailed
      onRetry={() => {
        reportConnection()
        void refetch()
      }}
    />
  )
}
