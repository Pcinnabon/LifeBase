import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import {
  useArchiveProgram,
  useDeleteProgram,
  useRestoreProgram,
  useStartProgram,
  useUpdateProgramSchedule,
  type ProgramResponse,
} from '@/api/generated'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { useRefreshPrograms } from './cache'
import { deviceToday, downloadProgram, type Schedule } from './format'
import { isProgramDefinition } from './kinds'
import { ScheduleDialog } from './ScheduleDialog'

type Dialog = 'schedule' | 'archive' | 'restore' | 'again' | 'delete' | null

/** Changing the days, the file, the archive: what a program's or a practice's page
 * offers. A practice takes any days and has its own texts. */
export function ProgramActions({ program }: { program: ProgramResponse }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const refresh = useRefreshPrograms()
  const [open, setOpen] = useState<Dialog>(null)
  // A new copy starts today unless the member picks another day.
  const [againFrom, setAgainFrom] = useState('')
  const close = () => setOpen(null)
  const done = () => {
    close()
    void refresh()
  }
  const reschedule = useUpdateProgramSchedule({ mutation: { onSuccess: done } })
  const archive = useArchiveProgram({ mutation: { onSuccess: done } })
  const restore = useRestoreProgram({ mutation: { onSuccess: done } })
  const again = useStartProgram({
    mutation: {
      onSuccess: (started) => {
        done()
        void navigate(`/workouts/programs/${started.id}`)
      },
    },
  })
  const remove = useDeleteProgram({
    mutation: {
      onSuccess: () => {
        void refresh()
        void navigate('/workouts/archive', { replace: true })
      },
    },
  })
  const current: Schedule = {
    weekdays: program.weekdays,
    startDate: program.start_date,
  }
  const perWeek = isProgramDefinition(program.definition)
    ? program.definition.workouts_per_week
    : null
  const practice = program.kind === 'practice'
  const archived = program.status === 'archived'

  return (
    <div className="flex flex-wrap gap-2 pt-2">
      {archived ? (
        <>
          <Button onClick={() => setOpen('restore')}>
            {t('workouts.actions.restore')}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setAgainFrom(deviceToday())
              setOpen('again')
            }}
          >
            {t('workouts.actions.startOver')}
          </Button>
        </>
      ) : (
        <>
          <Button variant="secondary" asChild>
            <Link to={`/workouts/programs/${program.id}/edit`}>
              {t('workouts.editor.edit')}
            </Link>
          </Button>
          <Button variant="secondary" onClick={() => setOpen('schedule')}>
            {t('workouts.actions.schedule')}
          </Button>
        </>
      )}
      <Button
        variant="secondary"
        onClick={() => downloadProgram(program.definition)}
      >
        {t('workouts.actions.download')}
      </Button>
      {archived ? (
        <Button variant="destructive" onClick={() => setOpen('delete')}>
          {t('workouts.actions.delete')}
        </Button>
      ) : (
        <Button variant="secondary" onClick={() => setOpen('archive')}>
          {t('workouts.actions.archive')}
        </Button>
      )}

      <ScheduleDialog
        open={open === 'schedule'}
        onOpenChange={(value) => setOpen(value ? 'schedule' : null)}
        title={t('workouts.actions.schedule')}
        submit={t('common.save')}
        workoutsPerWeek={perWeek}
        initial={current}
        pending={reschedule.isPending}
        error={reschedule.error}
        onSubmit={(schedule) =>
          reschedule.mutate({
            programId: program.id,
            data: {
              weekdays: schedule.weekdays,
              start_date: schedule.startDate,
            },
          })
        }
      />
      <ScheduleDialog
        open={open === 'restore'}
        onOpenChange={(value) => setOpen(value ? 'restore' : null)}
        title={t('workouts.actions.restore')}
        description={
          practice
            ? t('workouts.practice.restoreText')
            : t('workouts.restoreText')
        }
        submit={t('workouts.actions.restore')}
        workoutsPerWeek={perWeek}
        initial={current}
        pending={restore.isPending}
        error={restore.error}
        onSubmit={(schedule) =>
          restore.mutate({
            programId: program.id,
            data: {
              weekdays: schedule.weekdays,
              start_date: schedule.startDate,
            },
          })
        }
      />
      <ScheduleDialog
        open={open === 'again'}
        onOpenChange={(value) => setOpen(value ? 'again' : null)}
        title={t('workouts.actions.startOver')}
        description={
          practice
            ? t('workouts.practice.startOverText')
            : t('workouts.startOverText')
        }
        submit={t('workouts.actions.startOver')}
        workoutsPerWeek={perWeek}
        initial={{ weekdays: program.weekdays, startDate: againFrom }}
        pending={again.isPending}
        error={again.error}
        onSubmit={(schedule) =>
          again.mutate({
            data: {
              definition: program.definition,
              weekdays: schedule.weekdays,
              start_date: schedule.startDate,
            },
          })
        }
      />
      <ConfirmDialog
        open={open === 'archive'}
        onOpenChange={(value) => setOpen(value ? 'archive' : null)}
        title={
          practice
            ? t('workouts.practice.archiveTitle')
            : t('workouts.archiveTitle')
        }
        text={
          practice
            ? t('workouts.practice.archiveText')
            : t('workouts.archiveText')
        }
        confirm={t('workouts.actions.archive')}
        pending={archive.isPending}
        error={archive.error}
        onConfirm={() => archive.mutate({ programId: program.id })}
      />
      <ConfirmDialog
        open={open === 'delete'}
        onOpenChange={(value) => setOpen(value ? 'delete' : null)}
        title={
          practice
            ? t('workouts.practice.deleteTitle')
            : t('workouts.deleteTitle')
        }
        text={
          practice
            ? t('workouts.practice.deleteText')
            : t('workouts.deleteText')
        }
        confirm={t('workouts.actions.delete')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => remove.mutate({ programId: program.id })}
      />
    </div>
  )
}
