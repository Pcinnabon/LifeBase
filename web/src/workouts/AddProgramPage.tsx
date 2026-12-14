import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { ProgramChoiceStep } from './ProgramChoiceStep'
import { ScheduleStep } from './ScheduleStep'
import { readyToStart, useProgramStart } from './useProgramStart'

/** "Add a program": a sample or an uploaded file, then its days. */
export function AddProgramPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const state = useProgramStart(
    (id) => void navigate(`/workouts/programs/${id}`, { replace: true }),
  )
  const { choice, choose, start } = state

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
            ? t('workouts.add.chooseTitle')
            : t('workouts.add.scheduleTitle')}
        </h1>
      </div>
      {step === 0 ? (
        <ProgramChoiceStep value={choice} onChange={choose} allowNone={false} />
      ) : (
        <ScheduleStep state={state} />
      )}
      <div className="flex justify-between gap-2">
        <Button
          variant="outline"
          disabled={step === 0}
          onClick={() => setStep(0)}
        >
          {t('common.back')}
        </Button>
        {step === 0 ? (
          <Button disabled={choice === null} onClick={() => setStep(1)}>
            {t('common.next')}
          </Button>
        ) : (
          <Button
            disabled={!readyToStart(state) || start.isPending}
            onClick={() => {
              if (choice && choice.kind !== 'none') {
                start.mutate(choice)
              }
            }}
          >
            {t('workouts.add.start')}
          </Button>
        )}
      </div>
    </div>
  )
}
