import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import {
  useStartProgram,
  type ProgramDocument,
  type ProgramResponse,
} from '@/api/generated'
import { useFirstVisit } from '@/profile/useFirstVisit'
import { programAddress } from '../addresses'
import { useRefreshWorkouts } from '../cache'
import { ScheduleSheet } from './ScheduleSheet'
import { suggestedWeekdays } from './suggestedWeekdays'

/** The last step of a new activity: its days. Saving them creates it. */
export function NewScheduleSheet({
  document,
  onCreated,
  onClose,
}: {
  document: ProgramDocument
  /** Instead of opening the new activity. */
  onCreated?: (program: ProgramResponse) => void
  onClose: () => void
}) {
  const { t } = useTranslation('workouts')
  const navigate = useNavigate()
  const refresh = useRefreshWorkouts()
  const visit = useFirstVisit('workouts')
  const create = useStartProgram({
    mutation: {
      onSuccess: (program) => {
        void refresh()
        visit.finish()
        if (onCreated) onCreated(program)
        else void navigate(programAddress(program.id), { replace: true })
      },
    },
  })
  return (
    <ScheduleSheet
      weekdays={suggestedWeekdays(document.days_per_week)}
      total={document.total_workouts}
      submit={t('schedule.add')}
      saving={create.isPending}
      error={create.error}
      onSave={({ weekdays, start }) =>
        create.mutate({ data: { document, weekdays, start_date: start } })
      }
      onClose={onClose}
    />
  )
}
