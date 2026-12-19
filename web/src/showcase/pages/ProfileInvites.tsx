import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy, Share2, Link2, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { QrCode } from '@/watchlist/QrCode'
import { showcaseAvatar } from '../avatars'
import { DefaultAvatar } from '@/api/generated'

export type Invitation = { id: string; expires: number }
export function ProfileInvites({
  items,
  update,
  empty,
}: {
  items: Invitation[]
  update: (value: Invitation[]) => void
  empty: boolean
}) {
  const { t, i18n } = useTranslation('showcase', { keyPrefix: 'member' })
  const [expanded, expand] = useState('')
  const [feedback, show] = useState<'copied' | 'manual' | 'fallback'>()
  const date = (value: number) =>
    new Date(value).toLocaleDateString(i18n.language, { dateStyle: 'medium' })
  function create() {
    const id = String(Date.now())
    update([{ id, expires: Date.now() + 7 * 86400000 }, ...items])
    expand(id)
    show(undefined)
  }
  async function send(url: string, share = false) {
    try {
      if (share && !navigator.share) {
        show('fallback')
        return
      }
      if (share && navigator.share) {
        await navigator.share({ url })
        return
      }
      await navigator.clipboard.writeText(url)
      show('copied')
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError'))
        show('manual')
    }
  }
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">{t('inviteHint')}</p>
      <Button className="h-11" disabled={items.length >= 3} onClick={create}>
        <Link2 />
        {t('create')}
      </Button>
      {items.length >= 3 && <p>{t('limit')}</p>}
      <h3 className="font-bold">
        {t('active')} · {items.length}
      </h3>
      {!items.length && (
        <p className="text-muted-foreground">{t('noActive')}</p>
      )}
      {items.map(({ id, expires }) => {
        const url = new URL(window.location.href)
        url.hash =
          '/welcome?' +
          new URLSearchParams({
            invite: id,
            lang: i18n.language,
            full: '1',
          }).toString()
        return (
          <div key={id} className="min-w-0 rounded-md bg-muted p-3">
            <div className="flex flex-wrap items-center justify-between">
              <Button
                className="h-11"
                variant="ghost"
                aria-expanded={expanded === id}
                onClick={() => {
                  expand(expanded === id ? '' : id)
                  show(undefined)
                }}
              >
                {t('expires', { date: date(expires) })}
                <ChevronDown />
              </Button>
              <Button
                variant="destructive"
                onClick={() => update(items.filter((item) => item.id !== id))}
              >
                {t('revoke')}
              </Button>
            </div>
            {expanded === id && (
              <div className="grid min-w-0 gap-3 pt-2">
                <QrCode
                  label={t('qr')}
                  text={url.href}
                  className="mx-auto w-40 rounded-md p-2"
                />
                <a href={url.href} className="break-all text-sm underline">
                  {url.href}
                </a>
                <div className="flex flex-wrap gap-2">
                  <Button
                    className="h-11"
                    variant="secondary"
                    onClick={() => void send(url.href)}
                  >
                    {feedback === 'copied' ? <Check /> : <Copy />}
                    {t('copy')}
                  </Button>
                  <Button
                    className="h-11"
                    variant="secondary"
                    onClick={() => void send(url.href, true)}
                  >
                    <Share2 />
                    {t('share')}
                  </Button>
                </div>
                {feedback && <p role="status">{t(feedback)}</p>}
              </div>
            )}
          </div>
        )
      })}
      <h3 className="mt-3 font-bold">{t('accepted')}</h3>
      {empty ? (
        <p className="text-muted-foreground">{t('noAccepted')}</p>
      ) : (
        <div className="flex items-center gap-3">
          <img
            alt=""
            className="size-11 rounded-full"
            src={showcaseAvatar(DefaultAvatar.avatar_03)}
          />
          <div>
            <strong>{t('friend')}</strong>
            <p className="text-sm text-muted-foreground">
              {t('dateJoined', { date: date(Date.UTC(2025, 10, 12, 12)) })}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
