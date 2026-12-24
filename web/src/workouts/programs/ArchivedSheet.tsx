import { ChartColumn } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import {
  getProgram,
  useDeleteProgram,
  useRestoreProgram,
  type ProgramSummary,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { RowLink } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { openedFrom } from '@/layout/goBack'
import { statsAddress } from '../addresses'
import { useRefreshWorkouts } from '../cache'
import { downloadProgram, todayIn } from '../format'
import { ScheduleSheet } from './ScheduleSheet'

/** What can be done with an activity that is over. */
export function ArchivedSheet({
  program,
  onClose,
}: {
  program: ProgramSummary
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const location = useLocation()
  const { timezone } = useCurrentUser()
  const refresh = useRefreshWorkouts()
  /** Going on from where it stopped, or from the first workout. */
  const [returning, setReturning] = useState<'restore' | 'over' | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [failed, setFailed] = useState<unknown>(null)
  const done = {
    mutation: {
      onSuccess: () => {
        onClose()
        return refresh()
      },
    },
  }
  const restore = useRestoreProgram(done)
  const remove = useDeleteProgram(done)
  const programId = program.id

  if (returning) {
    const today = todayIn(timezone)
    return (
      <ScheduleSheet
        weekdays={program.weekdays}
        start={today}
        earliest={today}
        total={program.progress.total}
        submit={s(returning === 'over' ? 'card.startOver' : 'card.restore')}
        saving={restore.isPending}
        error={restore.error}
        onSave={({ weekdays, start }) =>
          restore.mutate({
            programId,
            data: {
              weekdays,
              start_date: start,
              starts_over: returning === 'over',
            },
          })
        }
        onClose={() => {
          restore.reset()
          setReturning(null)
        }}
      />
    )
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent sheet aria-describedby={undefined}>
        <DialogTitle>{program.name}</DialogTitle>
        <RowLink
          icon={ChartColumn}
          title={s('card.stats')}
          detail={s('programs.best', { count: program.streak.best })}
          to={statsAddress(programId)}
          state={openedFrom(location)}
        />
        {failed ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, failed)}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="secondary" onClick={() => setReturning('restore')}>
            {s('card.restore')}
          </Button>
          <Button variant="secondary" onClick={() => setReturning('over')}>
            {s('card.startOver')}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setFailed(null)
              getProgram(programId).then(
                ({ document }) => downloadProgram(document),
                setFailed,
              )
            }}
          >
            {s('card.download')}
          </Button>
          <Button variant="destructive" onClick={() => setDeleting(true)}>
            {s('card.delete')}
          </Button>
          <DialogClose asChild>
            <Button variant="ghost">{t('common.cancel')}</Button>
          </DialogClose>
        </DialogFooter>
        <ConfirmDialog
          open={deleting}
          onOpenChange={setDeleting}
          title={s('card.deleteTitle')}
          text={s('card.deleteText')}
          confirm={s('card.deleteConfirm')}
          pending={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate({ programId })}
        />
      </DialogContent>
    </Dialog>
  )
}
