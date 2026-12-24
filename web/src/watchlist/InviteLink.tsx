import { Check, Copy, Download, Share2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CreatedInviteResponse } from '@/api/generated'
import { formatLongDate } from '@/auth/session'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { qrPicture } from './qr'
import { QrCode } from './QrCode'

/** A new invite: the link to copy or share and its QR code to show or save. */
export function InviteLink({ invite }: { invite: CreatedInviteResponse }) {
  const { t, i18n } = useTranslation()
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null)
  const field = useRef<HTMLInputElement>(null)
  const canShare = typeof navigator.share === 'function'

  // Some browsers and embedded views refuse the clipboard API; then the selected text is
  // copied the old way, and if that fails too the link stays selected for copying by hand.
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invite.url)
      setCopied('yes')
      return
    } catch {
      // Fall through to the old way.
    }
    field.current?.focus()
    field.current?.select()
    // oxlint-disable-next-line typescript/no-deprecated -- the only fallback some views allow
    const done = document.execCommand('copy')
    setCopied(done ? 'yes' : 'failed')
  }
  const share = () =>
    navigator.share({ title: t('invite.title'), url: invite.url }).catch(() => {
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
    <div className="space-y-3">
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">{t('watchlist.inviteLink')}</span>
        <Input
          ref={field}
          readOnly
          value={invite.url}
          onFocus={(event) => event.target.select()}
        />
      </label>
      <p className="text-xs text-muted-foreground">
        {t('watchlist.linkExpires', {
          date: formatLongDate(i18n.language, invite.expires_at),
        })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => void copy()}>
          {copied === 'yes' ? <Check /> : <Copy />}
          {copied === 'yes' ? t('watchlist.copied') : t('watchlist.copy')}
        </Button>
        {canShare ? (
          <Button variant="secondary" size="sm" onClick={() => void share()}>
            <Share2 />
            {t('watchlist.share')}
          </Button>
        ) : null}
        <Button variant="secondary" size="sm" onClick={() => void saveQr()}>
          <Download />
          {t('watchlist.saveQr')}
        </Button>
      </div>
      {copied === 'failed' ? (
        <p role="alert" className="text-sm text-destructive">
          {t('watchlist.copyFailed')}
        </p>
      ) : null}
      <QrCode
        text={invite.url}
        label={t('watchlist.qrLabel')}
        className="mx-auto size-56 rounded-lg"
      />
    </div>
  )
}
