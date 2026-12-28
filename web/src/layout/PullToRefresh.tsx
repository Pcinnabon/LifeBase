import { useQueryClient } from '@tanstack/react-query'
import { LoaderCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { refreshAll } from '@/api/refresh'
import { showToast } from '@/components/toastStore'
import { checkForUpdate } from '@/pwa/register'
import { sendTicks } from '@/storage/ticks'
import { sendWaitingChanges } from '@/workouts/outbox'
import { pullToRefresh } from './pullGesture'

/** The circle of the gesture that refreshes a page (`pullToRefresh`): what is on the
 * screen is asked for again and only what has changed is drawn anew. */
export function PullToRefresh() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const refresh = useRef(() => Promise.resolve())
  useEffect(() => {
    refresh.current = async () => {
      setBusy(true)
      checkForUpdate()
      // Ticks made without a network go first, or the answers would not know them.
      await sendWaitingChanges(queryClient)
      await sendTicks(queryClient)
      const isFresh = await refreshAll(queryClient)
      setBusy(false)
      if (!isFresh) showToast({ text: t('refresh.failed'), failed: true })
    }
  })
  const circle = useCallback(
    (element: HTMLElement | null) =>
      element ? pullToRefresh(element, () => refresh.current()) : undefined,
    [],
  )
  return (
    <div ref={circle} className="pull-circle">
      <LoaderCircle aria-hidden="true" className="size-5.5" />
      {busy ? (
        <span role="status" className="sr-only">
          {t('refresh.busy')}
        </span>
      ) : null}
    </div>
  )
}
