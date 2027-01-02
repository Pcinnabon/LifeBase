import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation } from 'react-router'
import { reportConnection } from '@/api/connection'
import {
  getGetCurrentUserQueryKey,
  useAnswerAssistantRequest,
  useCheckAssistantRequest,
  useListAssistantConnections,
  type AssistantPermission,
  type AssistantRequestResponse,
  type UserResponse,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { Entry, Opening, StartFailed } from '@/auth/Entry'
import { isNotSignedIn, useCurrentUserQuery } from '@/auth/session'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { OfflineArt } from '@/illustrations/OfflineArt'
import { UnavailableArt } from '@/illustrations/UnavailableArt'
import { useOnline } from '@/pwa/online'
import { NOTICE, TEXT } from './look'
import { forgetRequest, rememberRequest } from './pending'
import { PermissionRows } from './Permissions'
import { areasOf, suggested } from './permissionWords'
import { addAssistantsTexts } from './texts'

addAssistantsTexts()

/**
 * An assistant sent a member here to be connected (`/connect?client_id=…`): who asks, what
 * it may do, yes or no. It is the authorization page of OAuth, so the address comes from
 * outside: everything in it is checked by the server, and the page only shows the answer.
 * Whoever cannot answer yet (signed out, a session that has ended, the first run) goes the
 * way of every page, through SessionGate, and comes back from there.
 */
export function ConnectPage() {
  const { search } = useLocation()
  const online = useOnline()
  const { data: user, error, isPending, refetch } = useCurrentUserQuery()
  const hasToWait =
    isNotSignedIn(error) ||
    (user !== undefined &&
      (!user.onboarding_completed_at || user.deletion_scheduled_at !== null))
  const isReady = user !== undefined && !hasToWait
  useEffect(() => {
    if (hasToWait) rememberRequest(search)
    else if (isReady) forgetRequest()
  }, [hasToWait, isReady, search])
  if (isPending && online) return <Opening />
  if (hasToWait) return <Navigate to="/" replace />
  if (user) {
    return <Request key={search} search={search} user={user} />
  }
  return (
    <StartFailed
      onRetry={() => {
        reportConnection()
        void refetch()
      }}
    />
  )
}

/** The profile may be a minute old: when the server no longer knows the session, it is asked
 * again, and the page above sends the member to sign in. */
function useSessionCheck() {
  const queryClient = useQueryClient()
  return (error: unknown) => {
    if (!isNotSignedIn(error)) return
    void queryClient.invalidateQueries({
      queryKey: getGetCurrentUserQueryKey(),
    })
  }
}

function Request({ search, user }: { search: string; user: UserResponse }) {
  const { t } = useTranslation()
  const online = useOnline()
  const { t: s } = useTranslation('assistants')
  const params = Object.fromEntries(new URLSearchParams(search))
  const check = useCheckAssistantRequest({
    mutation: { onError: useSessionCheck() },
  })
  const { mutate } = check
  useEffect(() => {
    mutate({
      data: { params: Object.fromEntries(new URLSearchParams(search)) },
    })
  }, [mutate, search])
  if (check.data) {
    return <Consent asked={check.data} params={params} user={user} />
  }
  if (!check.error || isNotSignedIn(check.error)) return <Opening />
  const isWrong = check.error instanceof ApiError && check.error.status < 500
  return (
    <Entry className="justify-center">
      <Summary
        alert
        art={isWrong || online ? <UnavailableArt /> : <OfflineArt />}
        title={s(isWrong ? 'connect.wrong' : 'connect.failed')}
        text={isWrong ? s('connect.wrongText') : errorMessage(t, check.error)}
      >
        {isWrong ? null : (
          <Button onClick={() => mutate({ data: { params } })}>
            {t('common.retry')}
          </Button>
        )}
        <Button asChild variant={isWrong ? 'default' : 'ghost'}>
          <Link to="/">{s('connect.home')}</Link>
        </Button>
      </Summary>
    </Entry>
  )
}

function Consent({
  asked,
  params,
  user,
}: {
  asked: AssistantRequestResponse
  params: Record<string, string>
  user: UserResponse
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('assistants')
  const online = useOnline()
  const areas = areasOf(asked.permissions, user.enabled_sections)
  const [allowed, setAllowed] = useState(() =>
    suggested(asked.permissions, areas),
  )
  // One assistant works at a time: the member learns whose place this one takes.
  const former = useListAssistantConnections().data?.items[0]
  const answer = useAnswerAssistantRequest({
    mutation: {
      // Back to the assistant: a page of its own, not of ours.
      onSuccess: ({ url }) => window.location.assign(url),
      onError: useSessionCheck(),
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
            {s('connect.text', { username: user.username })}
          </p>
        </div>
        {former ? (
          <p className={NOTICE}>
            {s('connect.replaces', { name: former.name })}
          </p>
        ) : null}
        <PermissionRows
          areas={areas}
          offered={asked.permissions}
          value={allowed}
          onChange={setAllowed}
        />
        {/* The name is only what the assistant says; the address is checked. */}
        <div className={`grid gap-2 ${TEXT}`}>
          <p>
            {asked.local
              ? s('connect.local')
              : s('connect.host', { host: asked.host })}
          </p>
          <p>{s('connect.outside')}</p>
        </div>
        {answer.error || !online ? (
          <p role="alert" className="text-sm/5 text-destructive">
            {online ? s('connect.notSent') : t('network.offline')}
          </p>
        ) : null}
        <div className="grid gap-2">
          <Button
            disabled={!online || allowed.length === 0}
            pending={busy}
            onClick={() => send(allowed)}
          >
            {s(busy ? 'connect.pending' : 'connect.yes')}
          </Button>
          <Button
            variant="ghost"
            disabled={busy || !online}
            onClick={() => send([])}
          >
            {s('connect.no')}
          </Button>
        </div>
      </section>
    </Entry>
  )
}
