import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/http'
import { errorMessage } from '@/i18n/errors'
import { isRejectedFile, workoutsPerWeek } from './programChoice'
import { ScheduleFields } from './ScheduleFields'
import type { ProgramStartState } from './useProgramStart'

/** The schedule step: days of the week and the start date, with the start's error. */
export function ScheduleStep({ state }: { state: ProgramStartState }) {
  const { t } = useTranslation()
  const { choice, schedule, setSchedule, start } = state
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {t('workouts.add.scheduleText')}
      </p>
      <ScheduleFields
        value={schedule}
        onChange={setSchedule}
        workoutsPerWeek={choice ? workoutsPerWeek(choice) : 0}
      />
      {start.error ? (
        <p role="alert" className="text-sm text-destructive">
          {isRejectedFile(choice, start.error)
            ? t('workouts.add.fileRejected')
            : choice?.kind === 'edited' &&
                start.error instanceof ApiError &&
                start.error.code === 'validation_error'
              ? t('workouts.editor.rejected')
              : errorMessage(t, start.error)}
        </p>
      ) : null}
    </div>
  )
}
