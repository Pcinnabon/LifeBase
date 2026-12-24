import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { WorkoutSessionResponse } from '@/api/generated'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { useLeaveTo } from '@/layout/goBack'
import type { SessionChanges } from './useSessionChanges'

/** What can be done with a finished workout: go on with it, or delete it. */
export function RecordActions({
  workout,
  changes,
  back,
  onReopen,
}: {
  workout: WorkoutSessionResponse
  changes: SessionChanges
  back: string
  onReopen?: () => void
}) {
  const { t } = useTranslation('workouts')
  const leaveTo = useLeaveTo()
  const [deleting, setDeleting] = useState(false)
  return (
    <>
      {workout.reopenable ? (
        <Button
          variant="secondary"
          pending={changes.reopen.pending}
          onClick={() => changes.reopen.run(onReopen)}
        >
          {t('session.reopen')}
        </Button>
      ) : null}
      <Button variant="destructive" onClick={() => setDeleting(true)}>
        {t('session.delete')}
      </Button>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t('session.deleteTitle')}
        text={t('session.deleteText')}
        confirm={t('session.deleteConfirm')}
        pending={changes.remove.pending}
        error={changes.remove.error}
        onConfirm={() => {
          // Its error is shown in the window.
          changes.remove.run(() => leaveTo(back)).catch(() => undefined)
        }}
      />
    </>
  )
}
