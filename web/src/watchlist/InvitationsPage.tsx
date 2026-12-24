import { useMutation } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'
import {
  ErrorCode,
  findPersonToInvite,
  useCreateWatchlistInvite,
  useInvitePersonToWatchlist,
  useListPeopleToInvite,
  useListWatchlistInvites,
  useRevokeWatchlistInvitation,
  useRevokeWatchlistInvite,
  type CreatedInviteResponse,
  type PersonToInviteResponse,
  type WatchlistResponse,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { Block, Row } from '@/components/Block'
import { Field } from '@/components/Field'
import { Skeleton } from '@/components/Skeleton'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useCloseTarget } from '@/layout/closeTarget'
import { Page } from '@/layout/Page'
import {
  normalizeUsername,
  USERNAME_MAX_LENGTH,
  USERNAME_PATTERN,
} from '@/profile/limits'
import { UserAvatar } from '@/profile/UserAvatar'
import { useOnline } from '@/pwa/online'
import { settingsAddress } from './addresses'
import { useRefreshWatchlists } from './cache'
import { OpenLinks, ReadyLink } from './InviteLinks'
import { ALL_MEMBERS, PEOPLE_TO_INVITE } from './limits'
import { ListFrame } from './ListFrame'

/** The owner invites: people they know, a person by the exact username, anyone by a link. */
export function InvitationsPage() {
  const { t } = useTranslation('watchlist')
  return (
    <ListFrame title={t('invite.title')} back={settingsAddress}>
      {(watchlist) =>
        watchlist.my_role === 'owner' ? (
          <Invitations watchlist={watchlist} />
        ) : (
          <Navigate to={settingsAddress(watchlist.id)} replace />
        )
      }
    </ListFrame>
  )
}

function hasCode(error: unknown, code: ErrorCode): boolean {
  return error instanceof ApiError && error.code === code
}

function Invitations({ watchlist }: { watchlist: WatchlistResponse }) {
  const { t: s } = useTranslation('watchlist')
  const close = useCloseTarget()
  const online = useOnline()
  const people = useListPeopleToInvite(watchlist.id, PEOPLE_TO_INVITE)
  const items = people.data?.items ?? []
  return (
    <Page
      title={s('invite.title')}
      section="watchlist"
      back={settingsAddress(watchlist.id)}
      close={close}
    >
      {people.data || people.isError ? (
        <Known
          watchlist={watchlist}
          people={items.filter((person) => person.is_known)}
          more={(people.data?.total ?? 0) > items.length}
          error={people.data ? null : people.error}
        />
      ) : online ? (
        <Skeleton count={2} />
      ) : null}
      <ByUsername
        watchlist={watchlist}
        // Found earlier: there is no other place to see that they have not answered yet.
        waiting={items.filter((person) => !person.is_known)}
      />
      <ByLink watchlist={watchlist} />
    </Page>
  )
}

function Heading({ children }: { children: string }) {
  return (
    <h2 className="font-sans text-[0.9375rem]/5 font-bold tracking-normal">
      {children}
    </h2>
  )
}

function Note({ children }: { children: ReactNode }) {
  return <p className="text-sm/5 text-muted-foreground">{children}</p>
}

/** People under the text of a block, parted by hairlines. */
function People({ children }: { children: ReactNode }) {
  return (
    <div className="-mb-3 grid grid-cols-[minmax(0,1fr)] divide-y divide-(--outline-variant)">
      {children}
    </div>
  )
}

/** A person and what can be done: invite, take the invitation back, or nothing. */
function Person({
  watchlist,
  person,
  onInvited,
}: {
  watchlist: WatchlistResponse
  person: PersonToInviteResponse
  onInvited?: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const online = useOnline()
  const refresh = useRefreshWatchlists()
  const failed = (error: unknown) =>
    showToast({
      section: 'watchlist',
      text: errorMessage(t, error),
      failed: true,
    })
  const invite = useInvitePersonToWatchlist({
    mutation: {
      onSuccess: async () => {
        await refresh()
        onInvited?.()
        showToast({ section: 'watchlist', text: s('invite.sent') })
      },
      onError: failed,
    },
  })
  const revoke = useRevokeWatchlistInvitation({
    mutation: {
      onSuccess: refresh,
      onError: (error) =>
        // Answered or out of date by now: the list shows what became of it.
        hasCode(error, ErrorCode.invitation_not_found)
          ? refresh()
          : failed(error),
    },
  })
  const { invitation } = person
  const [name, ids] = [
    person.display_name,
    { watchlistId: watchlist.id } as const,
  ]
  return (
    <div className="flex items-center gap-2">
      <Row
        className="min-w-0 flex-1"
        media={<UserAvatar user={person} className="size-11" />}
        title={name}
        detail={`@${person.username}`}
        value={
          person.is_member
            ? s('invite.already')
            : invitation
              ? s('invite.waiting')
              : undefined
        }
      />
      {person.is_member ? null : invitation ? (
        <Button
          variant="ghost"
          size="icon"
          className="-mr-3"
          disabled={!online}
          pending={revoke.isPending}
          aria-label={s('invite.revokePerson', { name })}
          onClick={() => revoke.mutate({ ...ids, invitationId: invitation.id })}
        >
          <X />
        </Button>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          disabled={!online}
          pending={invite.isPending}
          aria-label={s('invite.invitePerson', { name })}
          onClick={() =>
            invite.mutate({ ...ids, data: { user_id: person.user_id } })
          }
        >
          {s('invite.invite')}
        </Button>
      )}
    </div>
  )
}

function Known({
  watchlist,
  people,
  more,
  error,
}: {
  watchlist: WatchlistResponse
  people: PersonToInviteResponse[]
  /** Not everyone is here: there are too many. */
  more: boolean
  error: unknown
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  return (
    <Block aria-label={s('invite.known')}>
      <Heading>{s('invite.known')}</Heading>
      {error ? (
        <p role="alert" className="text-sm/5 text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : (
        <Note>
          {people.length > 0 ? s('invite.knownText') : s('invite.knownNobody')}
        </Note>
      )}
      {people.length > 0 ? (
        <People>
          {people.map((person) => (
            <Person
              key={person.user_id}
              watchlist={watchlist}
              person={person}
            />
          ))}
        </People>
      ) : null}
      {more ? <Note>{s('invite.knownMore')}</Note> : null}
    </Block>
  )
}

/** Only the exact username finds a person, as the server answers: no suggestions. */
function ByUsername({
  watchlist,
  waiting,
}: {
  watchlist: WatchlistResponse
  waiting: PersonToInviteResponse[]
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const online = useOnline()
  const [typed, setTyped] = useState('')
  const [wrong, setWrong] = useState(false)
  // Not a query: a search is limited per hour, so it runs only when asked for.
  const search = useMutation({
    mutationFn: (username: string) =>
      findPersonToInvite(watchlist.id, { username }),
  })
  const clear = () => {
    setWrong(false)
    search.reset()
  }
  const nobody =
    wrong || hasCode(search.error, ErrorCode.person_not_found)
      ? s('invite.nobody')
      : undefined
  const found = search.data
  return (
    <Block aria-label={s('invite.byUsername')}>
      <Heading>{s('invite.byUsername')}</Heading>
      <form
        noValidate
        className="grid gap-3.5"
        onSubmit={(event) => {
          event.preventDefault()
          const username = normalizeUsername(typed)
          if (!username || search.isPending) return
          clear()
          if (USERNAME_PATTERN.test(username)) search.mutate(username)
          else setWrong(true)
        }}
      >
        <Field
          label={t('username.label')}
          prefix="@"
          value={typed}
          // One more for the "@", which is often copied with it.
          maxLength={USERNAME_MAX_LENGTH + 1}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          hint={s('invite.whole')}
          error={
            nobody ?? (search.error ? errorMessage(t, search.error) : undefined)
          }
          onChange={(event) => {
            setTyped(event.target.value.replace(/^\s*@/, ''))
            clear()
          }}
        />
        <Button
          type="submit"
          variant="secondary"
          disabled={!online}
          pending={search.isPending}
        >
          {s('invite.find')}
        </Button>
      </form>
      {found || waiting.length > 0 ? (
        <People>
          {found ? (
            <Person
              watchlist={watchlist}
              person={found}
              onInvited={() => {
                setTyped('')
                clear()
              }}
            />
          ) : null}
          {waiting
            .filter((person) => person.user_id !== found?.user_id)
            .map((person) => (
              <Person
                key={person.user_id}
                watchlist={watchlist}
                person={person}
              />
            ))}
        </People>
      ) : null}
    </Block>
  )
}

function ByLink({ watchlist }: { watchlist: WatchlistResponse }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const online = useOnline()
  const refresh = useRefreshWatchlists()
  const invites = useListWatchlistInvites(watchlist.id, ALL_MEMBERS)
  const [created, setCreated] = useState<CreatedInviteResponse | null>(null)
  const create = useCreateWatchlistInvite({
    mutation: {
      onSuccess: (invite) => {
        setCreated(invite)
        void refresh()
      },
    },
  })
  const revoke = useRevokeWatchlistInvite()
  const active = invites.data?.items ?? []
  const error = create.error ?? (invites.data ? null : invites.error)
  return (
    <Block aria-label={s('invite.byLink')}>
      <Heading>{s('invite.byLink')}</Heading>
      <Note>{s('invite.byLinkText')}</Note>
      {error ? (
        <p role="alert" className="text-sm/5 text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
      <Button
        variant="secondary"
        disabled={!online}
        pending={create.isPending}
        onClick={() => create.mutate({ watchlistId: watchlist.id })}
      >
        {s('invite.create')}
      </Button>
      {active.length > 0 ? (
        <People>
          <OpenLinks
            invites={active}
            revoke={{
              ...revoke,
              send: (inviteId, done) =>
                revoke.mutate(
                  { watchlistId: watchlist.id, inviteId },
                  {
                    onSuccess: () => {
                      done()
                      create.reset()
                      void refresh()
                    },
                  },
                ),
            }}
          />
        </People>
      ) : null}
      <ReadyLink
        invite={created}
        title={s('invite.linkTitle')}
        onClose={() => setCreated(null)}
      />
    </Block>
  )
}
