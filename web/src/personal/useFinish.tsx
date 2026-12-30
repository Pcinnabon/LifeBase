import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useFinishErrand,
  useReopenErrand,
  useSkipErrand,
  type ErrandClosed,
  type ErrandResponse,
} from '@/api/generated'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { hideToastAbout, showToast } from '@/components/toastStore'
import { errorMessage } from '@/i18n/errors'
import { dayText } from '@/workouts/format'
import { useRefreshErrands } from './useRefreshErrands'

/**
 * "Done" and "not this time" from any page, each with a way back in the message about it.
 * An errand with something left to tick asks first, and with `asks` every one does.
 * `dialog` goes onto the page.
 */
export function useFinish({
  asks = false,
  onClosed,
}: {
  asks?: boolean
  onClosed?: (closed: ErrandClosed) => void
} = {}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('personal')
  const refresh = useRefreshErrands()
  const [asking, ask] = useState<ErrandResponse | null>(null)
  // The window keeps its text while it fades out.
  const [last, setLast] = useState(asking)
  if (asking && asking !== last) setLast(asking)
  const failed = (error: unknown) =>
    showToast({
      text: errorMessage(t, error),
      section: 'personal',
      failed: true,
    })
  const reopen = useReopenErrand({
    mutation: {
      // However it is taken back, the message must not offer it again.
      onMutate: ({ errandId }) => hideToastAbout(errandId),
      onSuccess: refresh,
      onError: failed,
    },
  })
  const told = (key: 'done' | 'skipped') => (closed: ErrandClosed) => {
    ask(null)
    onClosed?.(closed)
    showToast({
      text: closed.next?.date
        ? s(`closed.${key}Next`, {
            day: dayText(closed.next.date, i18n.language),
          })
        : s(`closed.${key}`),
      section: 'personal',
      about: closed.errand.id,
      action: {
        label: s('closed.undo'),
        onSelect: () => reopen.mutate({ errandId: closed.errand.id }),
      },
    })
    return refresh()
  }
  const done = useFinishErrand({
    mutation: { onSuccess: told('done'), onError: failed },
  })
  const skip = useSkipErrand({
    mutation: { onSuccess: told('skipped'), onError: failed },
  })
  const left = last ? last.steps_total - last.steps_done : 0
  return {
    /** The errand whose request is on its way. */
    pendingId:
      (done.isPending && done.variables.errandId) ||
      (skip.isPending && skip.variables.errandId) ||
      (reopen.isPending && reopen.variables.errandId) ||
      null,
    finish: (errand: ErrandResponse) => {
      if (asks || errand.steps_done < errand.steps_total) ask(errand)
      else done.mutate({ errandId: errand.id })
    },
    /** Takes "done" back. */
    reopen: (errand: ErrandResponse) => reopen.mutate({ errandId: errand.id }),
    skip: (errand: ErrandResponse) => skip.mutate({ errandId: errand.id }),
    dialog: (
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={() => ask(null)}
        title={s('closed.askTitle')}
        text={[
          asks ? last?.title : null,
          left > 0 ? s('closed.steps', { count: left }) : null,
        ]
          .filter(Boolean)
          .join('. ')}
        confirm={s(left > 0 ? 'closed.anyway' : 'closed.done')}
        pending={done.isPending}
        error={null}
        onConfirm={() => {
          if (asking) done.mutate({ errandId: asking.id })
        }}
      />
    ),
  }
}
