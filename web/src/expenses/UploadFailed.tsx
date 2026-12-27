import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/http'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { OfflineArt } from '@/illustrations/OfflineArt'
import { StatementArt } from '@/illustrations/StatementArt'
import { UnavailableArt } from '@/illustrations/UnavailableArt'
import { useOnline } from '@/pwa/online'

/** What is wrong with the file itself. A new reason is two lines of text, not a page. */
const REASONS = {
  statement_unknown: 'unknown',
  statement_locked: 'locked',
  statement_no_text: 'noText',
  statement_empty: 'empty',
  file_too_large: 'tooLarge',
} as const

function reasonOf(error: unknown) {
  if (!(error instanceof ApiError)) return null
  return Object.entries(REASONS).find(([code]) => code === error.code)?.[1]
}

/** One page for every file that gave nothing. */
export function UploadFailed({
  error,
  bank,
  onFile,
  onBank,
  onRetry,
  other,
}: {
  error: unknown
  /** The name of the chosen bank. */
  bank: string
  onFile: () => void
  onBank: () => void
  onRetry: () => void
  /** Another way for a file of a bank the section does not know. */
  other?: ReactNode
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const online = useOnline()
  const reason = reasonOf(error)
  const answered = error instanceof ApiError
  return (
    <Summary
      alert
      art={
        reason ? (
          <StatementArt problem />
        ) : answered ? (
          <UnavailableArt />
        ) : (
          <OfflineArt />
        )
      }
      title={s(`failed.${reason ?? 'network'}`, { bank })}
      text={
        reason
          ? s(`failed.${reason}Text`)
          : answered
            ? errorMessage(t, error)
            : s('failed.networkText')
      }
    >
      {reason ? (
        <Button disabled={!online} onClick={onFile}>
          {s('failed.otherFile')}
        </Button>
      ) : (
        <Button onClick={onRetry}>{t('common.retry')}</Button>
      )}
      <Button variant="secondary" onClick={onBank}>
        {s('failed.otherBank')}
      </Button>
      {reason === 'unknown' ? other : null}
    </Summary>
  )
}
