import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation } from 'react-router'
import { reportConnection } from '@/api/connection'
import {
  useAnswerAssistantRequest,
  useCheckAssistantRequest,
  type AssistantPermission,
  type AssistantRequestResponse,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { Entry, Opening, StartFailed } from '@/auth/Entry'
import { isNotSignedIn, useCurrentUserQuery } from '@/auth/session'
import { WelcomeContent } from '@/auth/WelcomePage'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { UnavailableArt } from '@/illustrations/UnavailableArt'
import { useOnline } from '@/pwa/online'
import { forgetRequest, rememberRequest } from './pending'
import { PermissionRows } from './Permissions'
import { chosen, USUAL } from './permissionWords'
import { addAssistantsTexts } from './texts'

addAssistantsTexts()

/**
 * An assistant sent a member here to be connected (`/connect?client_id=…`): who asks, what
 * it may do, yes or no. It is the authorization page of OAuth, so the address comes from
 * outside: everything in it is checked by the server, and the page only shows the answer.
 */
export function ConnectPage() {
  const { search } = useLocation()
  const online = useOnline()
  const { data: user, error, isPending, refetch } = useCurrentUserQuery()
  const isVisitor = !user && isNotSignedIn(error)
  useEffect(() => {
    // A new member goes through the first run before they come back.
    if (isVisitor || (user && !user.onboarding_completed_at)) {
      rememberRequest(search)
    } else if (user) forgetRequest()
  }, [isVisitor, search, user])
  if (isPending && online) return <Opening />
  if (user) {
    if (!user.onboarding_completed_at) return <Navigate to="/" replace />
    return <Request key={search} search={search} username={user.username} />
  }
  if (isVisitor) return <WelcomeContent />
  return (
    <StartFailed
      onRetry={() => {
        reportConnection()
        void refetch()
      }}
    />
  )
}

function Request({ search, username }: { search: string; username: string }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('assistants')
  const params = Object.fromEntries(new URLSearchParams(search))
  const check = useCheckAssistantRequest()
  const { mutate } = check
  useEffect(() => {
    mutate({
      data: { params: Object.fromEntries(new URLSearchParams(search)) },
    })
  }, [mutate, search])
  if (check.data) {
    return <Consent asked={check.data} params={params} username={username} />
  }
  if (!check.error) return <Opening />
  const isWrong = check.error instanceof ApiError && check.error.status < 500
  return (
    <Entry className="justify-center">
      <Summary
        alert
        art={<UnavailableArt />}
        title={s('connect.wrong')}
        text={isWrong ? s('connect.wrongText') : errorMessage(t, check.error)}
      >
        {isWrong ? null : (
          <Button onClick={() => mutate({ data: { params } })}>
            {t('common.retry')}
          </Button>
        )}
        <Button asChild variant="secondary">
          <Link to="/">{s('connect.home')}</Link>
        </Button>
      </Summary>
    </Entry>
  )
}

function Consent({
  asked,
  params,
  username,
}: {
  asked: AssistantRequestResponse
  params: Record<string, string>
  username: string
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('assistants')
  const online = useOnline()
  const [allowed, setAllowed] = useState<AssistantPermission[]>(
    USUAL.filter((one) => asked.permissions.includes(one)),
  )
  const answer = useAnswerAssistantRequest({
    mutation: {
      // Back to the assistant: a page of its own, not of ours.
      onSuccess: ({ url }) => window.location.assign(url),
    },
  })
  const send = (permissions: AssistantPermission[]) =>
    answer.mutate({ data: { params, permissions } })
  const busy = answer.isPending || answer.isSuccess
  return (
    <Entry className="justify-center">
      <section className="mx-auto grid w-full max-w-115 gap-5">
        <div className="grid gap-2">
          <h1 className="font-heading text-[1.625rem]/8 font-bold wrap-anywhere">
            {s('connect.title', { name: asked.name })}
          </h1>
          <p className="text-base/[1.4375rem] text-muted-foreground">
            {s('connect.text', { username })}
          </p>
        </div>
        <div className="rounded-xl bg-card px-4 py-1">
          <PermissionRows
            offered={asked.permissions}
            value={allowed}
            onChange={setAllowed}
          />
        </div>
        {/* The name is only what the assistant says; the address is checked. */}
        <p className="text-sm/5 text-muted-foreground">
          {asked.local
            ? s('connect.local')
            : s('connect.host', { host: asked.host })}{' '}
          {s('connect.outside')}
        </p>
        {answer.error ? (
          <p role="alert" className="text-sm/5 text-destructive">
            {errorMessage(t, answer.error)}
          </p>
        ) : null}
        <div className="grid gap-2">
          <Button
            disabled={!online}
            pending={busy}
            onClick={() => send(chosen(allowed))}
          >
            {s('connect.yes')}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => send([])}>
            {s('connect.no')}
          </Button>
        </div>
      </section>
    </Entry>
  )
}
