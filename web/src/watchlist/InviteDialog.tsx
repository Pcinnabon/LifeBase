import { useQueryClient } from '@tanstack/react-query'
import { Mail } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import {
  ErrorCode,
  getGetCurrentUserQueryKey,
  useAcceptInvite,
  usePreviewInvite,
  type InvitePreview,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { Tone } from '@/components/Tone'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { UserAvatar } from '@/profile/UserAvatar'
import { useRefreshWatchlists } from './cache'

/** Router state of Today: the invitation to show over it. */
export interface InviteState {
  invite?: string
}

/** The link is used, revoked or too old, or the watchlist is gone. */
function hasEnded(error: unknown): boolean {
  return error instanceof ApiError && error.code === ErrorCode.invite_not_found
}

function InviteWindow({
  picture,
  title,
  who,
  text,
  error,
  onClose,
  children,
}: {
  picture?: ReactNode
  title: string
  who?: string
  text?: string
  error?: string
  onClose: () => void
  /** Buttons. */
  children: ReactNode
}) {
  return (
    <Tone section="watchlist">
      <Dialog open onOpenChange={onClose}>
        <DialogContent
          className="text-center"
          {...(who || text ? {} : { 'aria-describedby': undefined })}
        >
          {picture ?? (
            <span className="mx-auto grid size-18 place-items-center rounded-full bg-tone-container text-on-tone-container">
              <Mail aria-hidden="true" className="size-7" />
            </span>
          )}
          <DialogTitle>{title}</DialogTitle>
          {who || text ? (
            <DialogDescription asChild>
              <div className="-mt-2 grid gap-3">
                {who ? (
                  <p className="font-semibold break-words text-foreground">
                    {who}
                  </p>
                ) : null}
                {text ? <p>{text}</p> : null}
              </div>
            </DialogDescription>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm/5 text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>{children}</DialogFooter>
        </DialogContent>
      </Dialog>
    </Tone>
  )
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
  const queryClient = useQueryClient()
  const refresh = useRefreshWatchlists()
  const { inviter, watchlist_name: name } = invite
  const accept = useAcceptInvite({
    mutation: {
      onSuccess: async () => {
        // Joining enables the watchlist section in the profile.
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: getGetCurrentUserQueryKey(),
          }),
          refresh(),
        ])
        onClose()
        showToast({
          section: 'watchlist',
          text: t('invite.joined', { name }),
        })
      },
    },
  })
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

function OpenInvite({
  token,
  onClose,
}: {
  token: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const preview = usePreviewInvite(token, { query: { retry: false } })
  if (preview.data) {
    return <Invitation token={token} invite={preview.data} onClose={onClose} />
  }
  if (hasEnded(preview.error)) return <Ended onClose={onClose} />
  if (preview.isError) {
    return (
      <InviteWindow
        title={t('loadFailed.title')}
        text={errorMessage(t, preview.error)}
        onClose={onClose}
      >
        <Button onClick={() => void preview.refetch()}>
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

/** An invitation to a watchlist over Today: who invites where, joining, or why the link
 * does not work. */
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
