import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Logo } from '@/components/Logo'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { OfflineArt } from '@/illustrations/OfflineArt'
import { UnavailableArt } from '@/illustrations/UnavailableArt'
import { syncStatusBar } from '@/layout/statusBar'
import { cn } from '@/lib/utils'
import { useOnline } from '@/pwa/online'

/** The mark with the name of the app. */
export function Brand({ className }: { className?: string }) {
  return (
    <strong
      className={cn(
        'flex items-center gap-2.5 font-heading text-lg/5.5 font-bold tracking-[-0.035em]',
        className,
      )}
    >
      <Logo size={28} />
      LifeBase
    </strong>
  )
}

/**
 * A page outside the portal: sign-in, the first run, the documents. It has one colour
 * (frame.css: `data-entry`) and a header without a bar.
 */
export function Entry({
  start = <Brand />,
  end,
  className,
  children,
}: {
  /** The left end of the header. */
  start?: ReactNode
  /** The right end of the header. */
  end?: ReactNode
  className?: string
  children: ReactNode
}) {
  useEffect(syncStatusBar, [])
  return (
    <div
      data-entry=""
      className="min-h-dvh bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-foreground"
    >
      <div className="mx-auto flex min-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-w-115 flex-col px-6 pt-2 pb-7 md:max-w-260 md:pt-4">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3">
          {start}
          {end}
        </header>
        <main className={cn('flex flex-1 flex-col', className)}>
          {children}
        </main>
      </div>
    </div>
  )
}

/** Before the website knows who is here: the mark alone. */
export function Opening() {
  const { t } = useTranslation()
  return (
    <div
      data-entry=""
      role="status"
      aria-label={t('start.opening')}
      className="grid min-h-dvh place-items-center bg-background text-foreground"
    >
      <Brand className="opening gap-3 text-2xl [&_svg]:size-10" />
    </div>
  )
}

/** The website could not find out who is here: the server or the network is down. */
export function StartFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation()
  const online = useOnline()
  return (
    <Entry className="justify-center">
      <Summary
        alert
        art={online ? <UnavailableArt /> : <OfflineArt />}
        title={online ? t('start.failed') : t('network.offline')}
        text={online ? t('start.failedText') : t('start.offlineText')}
      >
        <Button onClick={onRetry}>{t('common.retry')}</Button>
      </Summary>
    </Entry>
  )
}
