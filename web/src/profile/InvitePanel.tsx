import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ErrorCode,
  getListAppInvitesQueryKey,
  useCreateAppInvite,
  useListAppInvites,
  useListInvitedPeople,
  useRevokeAppInvite,
  type CreatedInviteResponse,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { formatLongDate } from '@/auth/session'
import { Block, Row } from '@/components/Block'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { OpenLinks, ReadyLink } from '@/watchlist/InviteLinks'
import type { PanelProps } from './panel'
import { UserAvatar } from './UserAvatar'

/** Far more than the server lets a member have open at once. */
const ALL_LINKS = { limit: 100 } as const

const LATEST_PEOPLE = { limit: 100 } as const

/** One-time links that let a new person into LifeBase, and who came by them. */
export function InvitePanel({ heading }: PanelProps) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('member')
  const online = useOnline()
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: getListAppInvitesQueryKey() })
  const links = useListAppInvites(ALL_LINKS)
  const [created, setCreated] = useState<CreatedInviteResponse | null>(null)
  const create = useCreateAppInvite({
    mutation: {
      onSuccess: (invite) => {
        setCreated(invite)
        void refresh()
      },
    },
  })
  const revoke = useRevokeAppInvite()
  const active = links.data?.items
  const full =
    create.error instanceof ApiError &&
    create.error.code === ErrorCode.invite_limit_reached
  const error = full ? null : (create.error ?? (active ? null : links.error))
  return (
    <>
      <Block heading={heading}>
        <p className="text-[0.9375rem]/5.5 text-muted-foreground">
          {s('invite.text')}
        </p>
        {error ? (
          <p role="alert" className="text-sm/5 text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        <Button
          className="md:min-w-44 md:justify-self-start"
          disabled={!online || full}
          pending={create.isPending}
          onClick={() => create.mutate()}
        >
          {s('invite.create')}
        </Button>
        {full && active ? (
          <p
            role="alert"
            className="rounded-xl bg-primary-container px-4 py-3 text-sm/5 text-on-primary-container"
          >
            {s('invite.full', { count: active.length })}
          </p>
        ) : null}
      </Block>
      {active ? (
        <Block rows title={s('invite.active')}>
          {active.length > 0 ? (
            <OpenLinks
              invites={active}
              revoke={{
                ...revoke,
                send: (inviteId, done) =>
                  revoke.mutate(
                    { inviteId },
                    {
                      onSuccess: () => {
                        done()
                        create.reset()
                        void refresh()
                        showToast({ text: s('invite.revoked') })
                      },
                    },
                  ),
              }}
            />
          ) : (
            <Nothing text={s('invite.noLinks')} />
          )}
        </Block>
      ) : null}
      <Joined />
      <ReadyLink
        invite={created}
        title={s('invite.linkTitle')}
        onClose={() => setCreated(null)}
      />
    </>
  )
}

function Nothing({ text }: { text: string }) {
  return <p className="pt-1 pb-3 text-sm/5 text-muted-foreground">{text}</p>
}

/** People who signed up with one of the member's links, the latest first. */
function Joined() {
  const { t: s, i18n } = useTranslation('member')
  const people = useListInvitedPeople(LATEST_PEOPLE)
  if (!people.data) return null
  const { items, total } = people.data
  return (
    <Block rows title={s('invite.joined')}>
      {items.length > 0 ? (
        items.map((person) => (
          <Row
            key={person.username}
            media={<UserAvatar user={person} className="size-11" />}
            title={person.display_name}
            detail={`@${person.username} · ${formatLongDate(i18n.language, person.joined_at)}`}
          />
        ))
      ) : (
        <Nothing text={s('invite.nobody')} />
      )}
      {total > items.length ? (
        <Nothing text={s('invite.latest', { count: items.length })} />
      ) : null}
    </Block>
  )
}
