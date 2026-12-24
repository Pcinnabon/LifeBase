import { useMutation } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { useListProgramSamples } from '@/api/generated'
import { ApiError } from '@/api/http'
import { useCurrentUser } from '@/auth/session'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useRefreshPrograms } from './cache'
import { scheduleFits, WEEKDAYS, type Schedule } from './format'
import { PracticeEditor } from './PracticeEditor'
import {
  parsePracticeFile,
  practiceReady,
  startChosenPractice,
  type PracticeChoice,
} from './practiceChoice'
import { MAX_PROGRAM_FILE_BYTES, todayIn } from './programChoice'
import { Option } from './ProgramChoiceStep'
import { ScheduleFields } from './ScheduleFields'

/** "Add a practice": a sample, an uploaded file or the member's own checklist, then
 * its days (every day to start with). */
export function AddPracticePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const user = useCurrentUser()
  const refresh = useRefreshPrograms()
  const [step, setStep] = useState(0)
  const [choice, setChoice] = useState<PracticeChoice | null>(null)
  const [schedule, setSchedule] = useState<Schedule>({
    weekdays: [...WEEKDAYS],
    startDate: todayIn(user.timezone),
  })
  const start = useMutation({
    mutationFn: (chosen: PracticeChoice) =>
      startChosenPractice(chosen, schedule),
    onSuccess: (practice) => {
      void refresh()
      void navigate(`/workouts/programs/${practice.id}`, { replace: true })
    },
  })
  const choose = (next: PracticeChoice) => {
    setChoice(next)
    start.reset()
  }
  const rejected =
    choice?.kind !== 'sample' &&
    start.error instanceof ApiError &&
    start.error.code === 'validation_error'

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Link
        to="/workouts"
        className="text-sm text-muted-foreground hover:underline"
      >
        {t('workouts.backToSection')}
      </Link>
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">
          {t('onboarding.step', { current: step + 1, total: 2 })}
        </p>
        <h1 className="text-2xl font-semibold">
          {step === 0
            ? t('workouts.practice.chooseTitle')
            : t('workouts.add.scheduleTitle')}
        </h1>
      </div>
      {step === 0 ? (
        <PracticeChoiceStep value={choice} onChange={choose} />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {t('workouts.practice.scheduleText')}
          </p>
          <ScheduleFields
            value={schedule}
            onChange={setSchedule}
            workoutsPerWeek={null}
          />
          {start.error ? (
            <p role="alert" className="text-sm text-destructive">
              {rejected
                ? t('workouts.practice.fileRejected')
                : errorMessage(t, start.error)}
            </p>
          ) : null}
        </div>
      )}
      <div className="flex justify-between gap-2">
        <Button
          variant="secondary"
          disabled={step === 0}
          onClick={() => setStep(0)}
        >
          {t('common.back')}
        </Button>
        {step === 0 ? (
          <Button disabled={!practiceReady(choice)} onClick={() => setStep(1)}>
            {t('common.next')}
          </Button>
        ) : (
          <Button
            disabled={!scheduleFits(schedule, null) || start.isPending}
            onClick={() => {
              if (choice) {
                start.mutate(choice)
              }
            }}
          >
            {t('workouts.practice.startPractice')}
          </Button>
        )}
      </div>
    </div>
  )
}

function PracticeChoiceStep({
  value,
  onChange,
}: {
  value: PracticeChoice | null
  onChange: (choice: PracticeChoice) => void
}) {
  const { t } = useTranslation()
  const samples = useListProgramSamples()
  const fileInput = useRef<HTMLInputElement>(null)
  const [fileError, setFileError] = useState(false)

  const readFile = async (file: File | undefined) => {
    if (!file) {
      return
    }
    const definition =
      file.size <= MAX_PROGRAM_FILE_BYTES
        ? parsePracticeFile(await file.text())
        : null
    setFileError(definition === null)
    if (definition) {
      onChange({ kind: 'file', fileName: file.name, definition })
    }
  }

  return (
    <div className="space-y-3">
      {samples.isPending ? (
        <p className="text-muted-foreground">{t('common.loading')}</p>
      ) : null}
      {samples.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(t, samples.error)}
        </p>
      ) : null}
      {samples.data
        ?.filter((sample) => sample.kind === 'practice')
        .map((sample) => (
          <Option
            key={sample.code}
            selected={value?.kind === 'sample' && value.code === sample.code}
            onClick={() =>
              onChange({ kind: 'sample', code: sample.code, name: sample.name })
            }
            title={sample.name}
            lines={[sample.description]}
          />
        ))}
      <Option
        selected={value?.kind === 'file'}
        onClick={() => fileInput.current?.click()}
        title={
          value?.kind === 'file'
            ? value.definition.name
            : t('workouts.add.fileTitle')
        }
        lines={[
          value?.kind === 'file'
            ? t('workouts.add.fileChosen', { file: value.fileName })
            : t('workouts.practice.fileText'),
        ]}
      />
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        className="hidden"
        data-testid="practice-file"
        onChange={(event) => {
          void readFile(event.target.files?.[0])
          // The same file can be picked again after it is fixed.
          event.target.value = ''
        }}
      />
      {fileError ? (
        <p role="alert" className="text-sm text-destructive">
          {t('workouts.practice.fileInvalid')}
        </p>
      ) : null}
      <Option
        selected={value?.kind === 'editor'}
        onClick={() => {
          if (value?.kind !== 'editor') {
            onChange({ kind: 'editor', definition: null })
          }
        }}
        title={t('workouts.practice.editor.title')}
        lines={[t('workouts.practice.editor.text')]}
      />
      {value?.kind === 'editor' ? (
        <PracticeEditor
          onChange={(definition) => onChange({ kind: 'editor', definition })}
        />
      ) : null}
    </div>
  )
}
