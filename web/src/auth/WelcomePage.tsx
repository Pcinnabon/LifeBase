import { Clapperboard, Dumbbell, HeartPulse } from 'lucide-react'
import { WelcomeHeader } from './WelcomeHeader'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router'
import { ErrorCode } from '@/api/generated'
import { Button } from '@/components/ui/button'
import { Door } from './WelcomeDoor'

import {
  formatLongDate,
  GOOGLE_SIGN_IN_URL,
  SIGN_IN_ERROR_PARAM,
  useCurrentUserQuery,
  type WelcomeState,
} from './session'

const items = [
  ['films', Clapperboard, 'watchlist'],
  ['sport', Dumbbell, 'workouts'],
  ['weight', HeartPulse, 'health'],
] as const
function isErrorCode(value: string): value is ErrorCode {
  return (Object.values(ErrorCode) as string[]).includes(value)
}

/**
 * The first screen for visitors and the portal's public homepage: what it is, Google
 * sign-in and the privacy policy (Google's brand check looks for both).
 */
export function WelcomePage() {
  const { data: user } = useCurrentUserQuery()
  if (user) {
    return <Navigate to="/" replace />
  }
  return <WelcomeContent />
}
export function WelcomeContent({ invite }: { invite?: string }) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('arrival')
  const [params] = useSearchParams()
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- router state is set only by useLeavePortal
  const state = useLocation().state as WelcomeState | null
  // After a failed sign-in Google's callback sends the browser back with a code.
  const code = params.get(SIGN_IN_ERROR_PARAM)
  const problem =
    code === null
      ? null
      : t(`errors.${isErrorCode(code) ? code : 'sign_in_failed'}`)

  const signIn = invite
    ? `${GOOGLE_SIGN_IN_URL}?${new URLSearchParams({ invite }).toString()}`
    : GOOGLE_SIGN_IN_URL
  return (
    <main className="@container flex min-h-dvh flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <WelcomeHeader />
      <div className="flex flex-1 px-6 pb-6">
        <div className="mx-auto flex w-full max-w-md flex-col justify-evenly gap-4 @2xl:grid @2xl:max-w-4xl @2xl:grid-cols-2 @2xl:items-center @2xl:gap-8">
          <Door />
          <div className="contents @2xl:block @2xl:space-y-7">
            <div className="space-y-5">
              <h1 className="font-heading text-2xl text-balance leading-tight font-bold">
                {s('headline')}
              </h1>
              <ul className="space-y-2">
                {items.map(([key, Icon, tone]) => (
                  <li
                    className="flex items-center gap-3 text-[15px]"
                    key={key}
                    data-section={tone}
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-md border bg-card text-tone">
                      <Icon size={22} />
                    </span>
                    {s(key)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-3">
              {invite && (
                <p className="rounded-md bg-tone-container p-3 text-sm text-on-tone-container">
                  {s('invited')}
                </p>
              )}
              {state?.deletionScheduledAt ? (
                <p
                  role="status"
                  className="rounded-lg border px-4 py-3 text-sm"
                >
                  {t('deletion.scheduled', {
                    date: formatLongDate(
                      i18n.language,
                      state.deletionScheduledAt,
                    ),
                  })}
                </p>
              ) : null}
              {problem ? (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/40 px-4 py-3 text-sm"
                >
                  {problem}
                </p>
              ) : null}

              <Button asChild className="h-12 w-full">
                <a href={signIn}>
                  {problem
                    ? s(code === 'registration_closed' ? 'other' : 'retry')
                    : t('auth.signInWithGoogle')}
                </a>
              </Button>
              <Link
                to="/privacy"
                state="arrival"
                className="block w-full text-center text-sm text-muted-foreground underline underline-offset-4"
              >
                {s('agree')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
