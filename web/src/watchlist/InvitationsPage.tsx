import { Copy, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'
import {
  useCreateWatchlistInvite,
  useListWatchlistInvites,
  useRevokeWatchlistInvite,
  type CreatedInviteResponse,
  type InviteResponse,
  type WatchlistResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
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
import { useCloseTarget } from '@/layout/closeTarget'
import { Page } from '@/layout/Page'
import { useOnline } from '@/pwa/online'
import { settingsAddress } from './addresses'
import { useRefreshWatchlists } from './cache'
import { ALL_MEMBERS } from './limits'
import { ListFrame } from './ListFrame'
import { qrPicture } from './qr'
import { QrCode } from './QrCode'

/** The owner invites people: one-time links and the ones nobody has used yet. */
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

function useUntil() {
  const { t, i18n } = useTranslation('watchlist')
  return (invite: { expires_at: string }) =>
    t('invite.until', {
      date: new Intl.DateTimeFormat(i18n.language, {
        day: 'numeric',
        month: 'long',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(invite.expires_at)),
    })
}

function Invitations({ watchlist }: { watchlist: WatchlistResponse }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const close = useCloseTarget()
  const online = useOnline()
  const until = useUntil()
  const refresh = useRefreshWatchlists()
  const invites = useListWatchlistInvites(watchlist.id, ALL_MEMBERS)
  const [created, setCreated] = useState<CreatedInviteResponse | null>(null)
  const [asking, ask] = useState<InviteResponse | null>(null)
  const create = useCreateWatchlistInvite({
    mutation: {
      onSuccess: (invite) => {
        setCreated(invite)
        void refresh()
      },
    },
  })
  const revoke = useRevokeWatchlistInvite({
    mutation: {
      onSuccess: () => {
        ask(null)
        void refresh()
      },
    },
  })
  const active = invites.data?.items ?? []
  const error = create.error ?? invites.error
  return (
    <Page
      title={s('invite.title')}
      section="watchlist"
      back={settingsAddress(watchlist.id)}
      close={close}
    >
      <Block>
        <p className="text-[0.9375rem]/5.5 text-muted-foreground">
          {s('invite.text')}
        </p>
        {error ? (
          <p role="alert" className="text-sm/5 text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        <Button
          disabled={!online}
          pending={create.isPending}
          onClick={() => create.mutate({ watchlistId: watchlist.id })}
        >
          {s('invite.create')}
        </Button>
      </Block>
      {active.length > 0 ? (
        <Block
          rows
          heading={
            <h2 className="pt-3 pb-1 font-sans text-[0.9375rem]/5 font-bold tracking-normal">
              {s('invite.active')}
            </h2>
          }
        >
          {active.map((invite) => (
            <button
              key={invite.id}
              type="button"
              disabled={!online}
              aria-haspopup="dialog"
              onClick={() => {
                revoke.reset()
                ask(invite)
              }}
              className="flex min-h-15 w-full items-center gap-3 text-left outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-60"
            >
              <X aria-hidden="true" className="size-5 text-destructive" />
              <span className="flex-1 font-semibold text-destructive">
                {s('invite.revoke')}
              </span>
              <span className="text-sm/5 text-muted-foreground">
                {until(invite)}
              </span>
            </button>
          ))}
        </Block>
      ) : null}
      <ReadyLink invite={created} onClose={() => setCreated(null)} />
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={() => ask(null)}
        title={s('invite.revokeTitle')}
        text={s('invite.revokeText')}
        confirm={s('invite.revoke')}
        pending={revoke.isPending}
        error={revoke.error}
        onConfirm={() => {
          if (!asking) return
          revoke.mutate({ watchlistId: watchlist.id, inviteId: asking.id })
        }}
      />
    </Page>
  )
}

/** A new link, shown once: the server keeps only its hash. */
function ReadyLink({
  invite,
  onClose,
}: {
  invite: CreatedInviteResponse | null
  onClose: () => void
}) {
  return (
    <Dialog open={invite !== null} onOpenChange={onClose}>
      <DialogContent sheet>
        {invite ? <Link invite={invite} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function Link({
  invite,
  onClose,
}: {
  invite: CreatedInviteResponse
  onClose: () => void
}) {
  const { t: s } = useTranslation('watchlist')
  const until = useUntil()
  const field = useRef<HTMLInputElement>(null)
  const [failed, setFailed] = useState(false)
  const canShare = typeof navigator.share === 'function'

  // Some browsers and embedded views refuse the clipboard API; then the selected text is
  // copied the old way, and if that fails too the link stays selected for copying by hand.
  const copy = async () => {
    setFailed(false)
    let done = false
    try {
      await navigator.clipboard.writeText(invite.url)
      done = true
    } catch {
      field.current?.focus()
      field.current?.select()
      // oxlint-disable-next-line typescript/no-deprecated -- the only fallback some views allow
      done = document.execCommand('copy')
    }
    if (done) showToast({ section: 'watchlist', text: s('invite.copied') })
    else setFailed(true)
  }
  const share = () =>
    navigator.share({ title: s('invite.title'), url: invite.url }).catch(() => {
      // The person closed the share sheet: nothing to do.
    })
  const saveQr = async () => {
    const picture = await qrPicture(invite.url)
    const address = URL.createObjectURL(picture)
    const link = document.createElement('a')
    link.href = address
    link.download = 'lifebase-invite.png'
    link.click()
    URL.revokeObjectURL(address)
  }
  return (
    <>
      <DialogTitle>{s('invite.ready')}</DialogTitle>
      <QrCode
        text={invite.url}
        label={s('invite.qr')}
        className="mx-auto size-50 rounded-md"
      />
      <DialogDescription>{until(invite)}</DialogDescription>
      <Field
        ref={field}
        readOnly
        label={s('invite.link')}
        value={invite.url}
        inputClassName="bg-none pr-12"
        hint={s('invite.keep')}
        error={failed ? s('invite.copyFailed') : undefined}
        onFocus={(event) => event.target.select()}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={s('invite.copy')}
          className="absolute right-0 bottom-1"
          onClick={() => void copy()}
        >
          <Copy />
        </Button>
      </Field>
      <DialogFooter>
        {canShare ? (
          <Button onClick={() => void share()}>{s('invite.share')}</Button>
        ) : (
          <Button onClick={() => void copy()}>{s('invite.copy')}</Button>
        )}
        <Button variant="secondary" onClick={() => void saveQr()}>
          {s('invite.saveQr')}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          {s('invite.done')}
        </Button>
      </DialogFooter>
    </>
  )
}
