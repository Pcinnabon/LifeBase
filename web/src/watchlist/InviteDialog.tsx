import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import {
  ErrorCode,
  InviteKind,
  useAcceptInvite,
  useGetInviteSender,
  usePreviewInvite,
  type InvitePreview,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { useCurrentUser } from '@/auth/session'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { UserAvatar } from '@/profile/UserAvatar'
import { InviteWindow } from './InviteWindow'
import { useJoined } from './useJoined'

/** Router state of Today: the invitation to show over it. */
export interface InviteState {
  invite?: string
}

/** The link is used, revoked or too old, or the watchlist is gone. */
function hasEnded(error: unknown): boolean {
  return error instanceof ApiError && error.code === ErrorCode.invite_not_found
}

function Invitation({
  token,
  invite,
  onClose,
}: {
  token: string
  invite: InvitePreview
  onClose: () => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { inviter, watchlist_name: name } = invite
  const joined = useJoined(name, onClose)
  const accept = useAcceptInvite({ mutation: { onSuccess: joined } })
  const picture = inviter ? (
    <UserAvatar user={inviter} className="mx-auto size-18 text-2xl" />
  ) : undefined
  const title = t('invite.name', { name })

  if (hasEnded(accept.error)) return <Ended onClose={onClose} />
  if (invite.already_member) {
    return (
      <InviteWindow
        picture={picture}
        title={title}
        who={t('invite.alreadyMember')}
        onClose={onClose}
      >
        <Button
          onClick={() => void navigate(`/watchlist/${invite.watchlist_id}`)}
        >
          {t('invite.open')}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          {t('common.close')}
        </Button>
      </InviteWindow>
    )
  }
  return (
    <InviteWindow
      picture={picture}
      title={title}
      who={
        inviter
          ? t('invite.invites', { name: inviter.display_name })
          : t('invite.invitesUnknown')
      }
      text={t('invite.visible')}
      error={accept.error ? errorMessage(t, accept.error) : undefined}
      onClose={onClose}
    >
      <Button
        pending={accept.isPending}
        onClick={() => accept.mutate({ token })}
      >
        {t('invite.accept')}
      </Button>
      <Button variant="ghost" onClick={onClose}>
        {t('invite.notNow')}
      </Button>
    </InviteWindow>
  )
}

function Ended({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <InviteWindow
      title={t('invite.ended')}
      text={t('invite.endedText')}
      onClose={onClose}
    >
      <Button onClick={onClose}>{t('invite.gotIt')}</Button>
    </InviteWindow>
  )
}

/** A link to LifeBase itself brings in new people only: a member does not use it up. */
function AlreadyIn({
  sender,
  onClose,
}: {
  sender: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { username } = useCurrentUser()
  return (
    <InviteWindow
      brand
      title={t('invite.alreadyIn')}
      // Members try their own links too.
      who={
        sender === username
          ? undefined
          : t('invite.sender', { username: sender })
      }
      text={t('invite.stillWorks')}
      onClose={onClose}
    >
      <Button onClick={onClose}>{t('invite.gotIt')}</Button>
    </InviteWindow>
  )
}

function OpenInvite({
  token,
  onClose,
}: {
  token: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const sender = useGetInviteSender(token, { query: { retry: false } })
  const toWatchlist = sender.data?.kind === InviteKind.watchlist
  const preview = usePreviewInvite(token, {
    query: { retry: false, enabled: toWatchlist },
  })
  const failed = sender.isError ? sender : preview.isError ? preview : null
  if (sender.data?.kind === InviteKind.app) {
    return <AlreadyIn sender={sender.data.username} onClose={onClose} />
  }
  if (preview.data) {
    return <Invitation token={token} invite={preview.data} onClose={onClose} />
  }
  if (hasEnded(failed?.error)) return <Ended onClose={onClose} />
  if (failed) {
    return (
      <InviteWindow
        title={t('loadFailed.title')}
        text={errorMessage(t, failed.error)}
        onClose={onClose}
      >
        <Button onClick={() => void failed.refetch()}>
          {t('common.retry')}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          {t('common.close')}
        </Button>
      </InviteWindow>
    )
  }
  // Today is on the screen meanwhile.
  return null
}

/** An opened link over Today: who invites where, joining, or why the link does not work. */
export function InviteDialog() {
  const navigate = useNavigate()
  const { search, state } = useLocation()
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- router state is set only by this app
  const token = (state as InviteState | null)?.invite
  if (!token) return null
  return (
    <OpenInvite
      token={token}
      onClose={() =>
        void navigate({ pathname: '/', search }, { replace: true, state: null })
      }
    />
  )
}
