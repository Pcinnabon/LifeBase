import { Clapperboard, Dumbbell, Heart } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router'
import { checkServer } from '@/api/connection'
import { ErrorCode, useGetInviteSender } from '@/api/generated'
import { ApiError } from '@/api/http'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useOnline } from '@/pwa/online'
import { Entry } from './Entry'
import { LanguageMenu } from './LanguageMenu'
import {
  formatLongDate,
  GOOGLE_SIGN_IN_URL,
  SIGN_IN_ERROR_PARAM,
  useCurrentUserQuery,
  type WelcomeState,
} from './session'
import { Door } from './WelcomeDoor'

const FEATURES = [
  ['films', Clapperboard],
  ['sport', Dumbbell],
  ['weight', Heart],
] as const

function isErrorCode(value: string): value is ErrorCode {
  return (Object.values(ErrorCode) as string[]).includes(value)
}

/**
 * The first screen for visitors and the portal's public homepage: what it is, Google
 * sign-in, the terms and the privacy policy (Google's brand check looks for them).
 */
export function WelcomePage() {
  const { data: user } = useCurrentUserQuery()
  if (user) {
    return <Navigate to="/" replace />
  }
  return <WelcomeContent />
}

interface Notice {
  text: string
  /** Something went wrong. */
  bad?: boolean
}

/** The one thing worth saying above the button: the most urgent of what is known. */
function useNotice(ended: boolean): Notice | null {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('arrival')
  const [params] = useSearchParams()
  const online = useOnline()
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- router state is set only by this app (WelcomeState)
  const state = useLocation().state as WelcomeState | null
  // After a failed sign-in Google's callback sends the browser back with a code.
  const code = params.get(SIGN_IN_ERROR_PARAM)
  if (!online) return { text: s('offline'), bad: true }
  if (code !== null) {
    const known = isErrorCode(code) ? code : ErrorCode.sign_in_failed
    return {
      text: t(`errors.${known}`),
      bad: known !== ErrorCode.sign_in_cancelled,
    }
  }
  if (state?.deletionScheduledAt) {
    const date = formatLongDate(i18n.language, state.deletionScheduledAt)
    return { text: t('deletion.scheduled', { date }) }
  }
  if (state?.expired) return { text: s('expired') }
  return ended ? { text: t('errors.invite_not_found'), bad: true } : null
}

/** Whether the browser is on its way to Google. Coming back with "Back" shows the page as
 * it was left, so the button is given back. */
function useLeaving() {
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    const back = () => setLeaving(false)
    window.addEventListener('pageshow', back)
    return () => window.removeEventListener('pageshow', back)
  }, [])
  return [leaving, () => setLeaving(true)] as const
}

function SignIn({ invite }: { invite?: string }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('arrival')
  const [params] = useSearchParams()
  const online = useOnline()
  const [leaving, leave] = useLeaving()
  if (!online) {
    return (
      <Button className="w-full" onClick={() => void checkServer()}>
        {s('retry')}
      </Button>
    )
  }
  const address = invite
    ? `${GOOGLE_SIGN_IN_URL}?${new URLSearchParams({ invite }).toString()}`
    : GOOGLE_SIGN_IN_URL
  const code = params.get(SIGN_IN_ERROR_PARAM)
  const refused = code === ErrorCode.registration_closed
  const failed = code !== null && code !== ErrorCode.sign_in_cancelled
  return (
    <Button
      asChild
      className={cn(
        'w-full',
        leaving &&
          'pointer-events-none bg-tone-container text-on-tone-container',
      )}
    >
      <a href={address} aria-busy={leaving || undefined} onClick={leave}>
        {leaving
          ? s('leaving')
          : refused
            ? s('other')
            : failed
              ? s('retry')
              : t('auth.signInWithGoogle')}
      </a>
    </Button>
  )
}

export function WelcomeContent({ invite }: { invite?: string }) {
  const { t: s } = useTranslation('arrival')
  // Anyone who holds the link may see whose it is; where it leads is told after sign-in.
  const sender = useGetInviteSender(invite ?? '', {
    query: { enabled: invite !== undefined, retry: false },
  })
  const notice = useNotice(
    sender.error instanceof ApiError &&
      sender.error.code === ErrorCode.invite_not_found,
  )
  const link = 'underline underline-offset-3'
  return (
    <Entry end={<LanguageMenu />}>
      <article className="screen-in my-auto w-full py-1 md:grid md:grid-cols-[1.2fr_1fr] md:items-center md:gap-15 md:py-6">
        <div
          className={cn(
            'mx-auto mb-3 max-w-full md:mb-0 md:w-full',
            // A phone has to fit the notice and the button on one screen.
            notice ? 'w-52.5' : 'w-75',
          )}
        >
          <Door />
        </div>
        <div>
          {sender.data ? (
            <p className="mb-2 text-[0.9375rem]/5 font-semibold break-words text-on-primary-container">
              {s('invitedBy', { username: sender.data.username })}
            </p>
          ) : null}
          <h1 className="mb-4.5 text-2xl/7.5 font-bold text-balance md:text-[2.125rem]/10.5">
            {s('headline')}
          </h1>
          <ul className="mb-6 grid gap-2.5 md:mb-9">
            {FEATURES.map(([key, Icon]) => (
              <li
                key={key}
                className="flex items-center gap-3 text-[0.9375rem]"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card">
                  <Icon aria-hidden="true" size={22} strokeWidth={1.8} />
                </span>
                {s(key)}
              </li>
            ))}
          </ul>
          {notice ? (
            <p
              role={notice.bad ? 'alert' : 'status'}
              className={cn(
                'mb-4 rounded-xl px-4 py-3 text-sm/5',
                notice.bad
                  ? 'bg-(--error-container) text-(--on-error-container)'
                  : 'bg-primary-container text-on-primary-container',
              )}
            >
              {notice.text}
            </p>
          ) : null}
          <SignIn invite={invite} />
          <p className="mt-3 text-center text-[0.8125rem]/4.5 text-muted-foreground">
            <Trans
              t={s}
              i18nKey="agree"
              components={{
                terms: <Link to="/terms" className={link} />,
                privacy: <Link to="/privacy" className={link} />,
              }}
            />
          </p>
        </div>
      </article>
    </Entry>
  )
}
