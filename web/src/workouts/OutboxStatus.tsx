import { useQueryClient } from '@tanstack/react-query'
import { CloudOff, X } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/http'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useHoldAppUpdate } from '@/pwa/hold'
import { dateText } from './format'
import { dismissRejection, startSending, useOutbox } from './outbox'

/**
 * The workout outbox on every page: sends the waiting changes whenever it can, says
 * how many wait, keeps the current version of the app while they do (a reload must not
 * lose the moment they wait for), and tells when the server refused some.
 */
export function OutboxStatus() {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const outbox = useOutbox()
  const waiting = outbox.changes.length
  useEffect(() => startSending(queryClient), [queryClient])
  useHoldAppUpdate(waiting > 0)

  return (
    <>
      {waiting > 0 ? (
        <p
          role="status"
          className="mb-4 flex items-center gap-2 rounded-lg border bg-muted px-3 py-2 text-sm text-muted-foreground"
        >
          <CloudOff aria-hidden="true" className="size-4 shrink-0" />
          {t('workouts.outbox.waiting', { count: waiting })}
        </p>
      ) : null}
      {outbox.rejected.map((item) => (
        <div
          key={item.id}
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-destructive/50 px-3 py-2 text-sm text-destructive"
        >
          <p className="flex-1">
            {t('workouts.outbox.refused', {
              date: dateText(item.day, i18n.language),
              reason: errorMessage(t, new ApiError(409, item.code)),
            })}
          </p>
          <Button
            variant="ghost"
            size="icon"
            className="size-6 shrink-0"
            aria-label={t('workouts.outbox.dismiss')}
            onClick={() => void dismissRejection(item.id)}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      ))}
    </>
  )
}
