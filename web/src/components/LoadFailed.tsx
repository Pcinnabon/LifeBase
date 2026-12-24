import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/http'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { OfflineArt } from '@/illustrations/OfflineArt'
import { UnavailableArt } from '@/illustrations/UnavailableArt'
import { useOnline } from '@/pwa/online'
import { Summary } from './Summary'

/** A page that could not load: why, and a button that tries again. */
export function LoadFailed({
  title,
  error,
  onRetry,
  children,
}: {
  /** What did not load; by default a general phrase. */
  title?: string
  error: unknown
  onRetry?: () => void
  children?: React.ReactNode
}) {
  const { t } = useTranslation()
  const online = useOnline()
  // What is not there or not the member's will not appear on a second try.
  const final =
    error instanceof ApiError && (error.status === 404 || error.status === 403)
  return (
    <Summary
      alert
      art={online ? <UnavailableArt /> : <OfflineArt />}
      title={online ? (title ?? t('loadFailed.title')) : t('network.offline')}
      text={errorMessage(t, error)}
    >
      {onRetry && !final ? (
        <Button onClick={onRetry}>{t('common.retry')}</Button>
      ) : null}
      {children}
    </Summary>
  )
}
