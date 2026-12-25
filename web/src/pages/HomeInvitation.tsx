import { useQueryClient } from '@tanstack/react-query'
import { Mail } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ErrorCode,
  getListMyInvitationsQueryKey,
  useAcceptInvitation,
  useDeclineInvitation,
  type InvitationResponse,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { RowButton } from '@/components/Block'
import { Tone } from '@/components/Tone'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { UserAvatar } from '@/profile/UserAvatar'
import { InviteWindow } from '@/watchlist/InviteWindow'
import { useJoined } from '@/watchlist/useJoined'
import { HERO_BUTTON, HomeHero } from './HomeHero'

/** An invitation to a watchlist: the main task (`lead`) or a row under it. */
export function HomeInvitation({
  invitation,
  lead = false,
}: {
  invitation: InvitationResponse
  lead?: boolean
}) {
  const { t } = useTranslation('today')
  const [open, setOpen] = useState(false)
  const { inviter, watchlist_name: list } = invitation
  return (
    <Tone section="watchlist">
      {lead ? (
        <HomeHero
          icon={Mail}
          category={t('invitation')}
          title={list}
          detail={t('invites', { name: inviter.display_name })}
        >
          <Button
            className={HERO_BUTTON}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            {t('openInvitation')}
          </Button>
        </HomeHero>
      ) : (
        <RowButton
          section="watchlist"
          icon={Mail}
          title={t('invitation')}
          detail={`${inviter.display_name} · ${list}`}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        />
      )}
      {open ? (
        <Answer invitation={invitation} onClose={() => setOpen(false)} />
      ) : null}
    </Tone>
  )
}

function Answer({
  invitation,
  onClose,
}: {
  invitation: InvitationResponse
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('today')
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: getListMyInvitationsQueryKey() })
  const { id, inviter, watchlist_name: name } = invitation
  const joined = useJoined(name, onClose)
  const accept = useAcceptInvitation({ mutation: { onSuccess: joined } })
  const decline = useDeclineInvitation({
    mutation: {
      onSuccess: async () => {
        await refresh()
        onClose()
        showToast({ section: 'watchlist', text: s('declined') })
      },
    },
  })
  const error = accept.error ?? decline.error
  if (
    error instanceof ApiError &&
    error.code === ErrorCode.invitation_not_found
  ) {
    const leave = () => {
      onClose()
      void refresh()
    }
    return (
      <InviteWindow
        title={t('invite.ended')}
        text={s('invitationEnded')}
        onClose={leave}
      >
        <Button onClick={leave}>{t('invite.gotIt')}</Button>
      </InviteWindow>
    )
  }
  const busy = accept.isPending || decline.isPending
  return (
    <InviteWindow
      answers
      picture={
        <UserAvatar user={inviter} className="mx-auto size-18 text-2xl" />
      }
      title={t('invite.name', { name })}
      who={t('invite.invites', { name: inviter.display_name })}
      text={t('invite.visible')}
      error={error ? errorMessage(t, error) : undefined}
      onClose={onClose}
    >
      <Button
        pending={accept.isPending}
        disabled={busy}
        onClick={() => {
          decline.reset()
          accept.mutate({ invitationId: id })
        }}
      >
        {t('invite.accept')}
      </Button>
      <Button
        variant="ghost"
        pending={decline.isPending}
        disabled={busy}
        onClick={() => {
          accept.reset()
          decline.mutate({ invitationId: id })
        }}
      >
        {s('decline')}
      </Button>
    </InviteWindow>
  )
}
