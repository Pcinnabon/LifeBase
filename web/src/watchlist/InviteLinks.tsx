import { Copy, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CreatedInviteResponse, InviteResponse } from '@/api/generated'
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
import { useOnline } from '@/pwa/online'
import { qrPicture } from './qr'
import { QrCode } from './QrCode'
import { addWatchlistTexts } from './texts'

// The profile shows links to LifeBase without opening the section.
addWatchlistTexts()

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

/** The links nobody has used yet. The link itself is shown once, so an open one can only be
 * revoked. */
export function OpenLinks({
  invites,
  revoke,
}: {
  invites: InviteResponse[]
  revoke: {
    isPending: boolean
    error: unknown
    reset: () => void
    /** Revokes the link and then calls `done`. */
    send: (inviteId: string, done: () => void) => void
  }
}) {
  const { t: s } = useTranslation('watchlist')
  const online = useOnline()
  const until = useUntil()
  const [asking, ask] = useState<InviteResponse | null>(null)
  return (
    <>
      {invites.map((invite) => (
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
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={() => ask(null)}
        title={s('invite.revokeTitle')}
        text={s('invite.revokeText')}
        confirm={s('invite.revoke')}
        pending={revoke.isPending}
        error={revoke.error}
        onConfirm={() => {
          if (asking) revoke.send(asking.id, () => ask(null))
        }}
      />
    </>
  )
}

/** A new link, shown once: the server keeps only its hash. */
export function ReadyLink({
  invite,
  title,
  onClose,
}: {
  invite: CreatedInviteResponse | null
  /** What the link is called when it is shared. */
  title: string
  onClose: () => void
}) {
  return (
    <Dialog open={invite !== null} onOpenChange={onClose}>
      <DialogContent sheet>
        {invite ? (
          <Link invite={invite} title={title} onClose={onClose} />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function Link({
  invite,
  title,
  onClose,
}: {
  invite: CreatedInviteResponse
  title: string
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
    navigator.share({ title, url: invite.url }).catch(() => {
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
