import { workouts } from '@/sections'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router'
import { putBodyWeight, updateCurrentUser } from '@/api/generated'
import { useCurrentUser, useStoreProfile } from '@/auth/session'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/i18n/errors'
import { parseWeight, WEIGHT_MAX, WEIGHT_MIN } from './bodyWeight'
import { todayIn } from './programChoice'
import { ProgramChoiceStep } from './ProgramChoiceStep'
import { ScheduleStep } from './ScheduleStep'
import { readyToStart, useProgramStart } from './useProgramStart'

const SECTION = workouts.id

type Step = 'program' | 'schedule' | 'weight'

/** Opens the section setup the first time, then the section itself. */
export function WorkoutsSetupRoute() {
  const user = useCurrentUser()
  if (user.completed_section_setups.includes(SECTION)) {
    return <Navigate to={workouts.path} replace />
  }
  return <WorkoutsSetupPage />
}

/**
 * The workouts section's first-use setup in short steps: a program (a sample, a file
 * or none), its days, the current body weight. Every step can be skipped; once done
 * or skipped, the setup is not asked again.
 */
export function WorkoutsSetupPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const user = useCurrentUser()
  const storeProfile = useStoreProfile()
  const [step, setStep] = useState<Step>('program')
  const [started, setStarted] = useState(false)
  const [weightText, setWeightText] = useState('')
  const program = useProgramStart(() => {
    setStarted(true)
    setStep('weight')
  })
  const { choice, choose, start } = program
  const weight = parseWeight(weightText)

  const finish = useMutation({
    mutationFn: async (withWeight: boolean) => {
      if (withWeight && typeof weight === 'number') {
        await putBodyWeight(todayIn(user.timezone), { weight_kg: weight })
      }
      return updateCurrentUser({
        completed_section_setups: [...user.completed_section_setups, SECTION],
      })
    },
    onSuccess: (updated) => {
      storeProfile(updated)
      void navigate('/workouts', { replace: true })
    },
  })

  const steps: Step[] =
    choice?.kind === 'none'
      ? ['program', 'weight']
      : ['program', 'schedule', 'weight']
  const index = steps.indexOf(step)
  const back = () => setStep(steps[index - 1] ?? 'program')
  const titles: Record<Step, string> = {
    program: t('workouts.setup.title'),
    schedule: t('workouts.add.scheduleTitle'),
    weight: t('workouts.setup.weightTitle'),
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          {t('onboarding.step', { current: index + 1, total: steps.length })}
        </span>
        <Button
          variant="ghost"
          size="sm"
          disabled={finish.isPending || start.isPending}
          onClick={() => finish.mutate(false)}
        >
          {t('onboarding.skip')}
        </Button>
      </div>
      <h1 className="text-2xl font-semibold">{titles[step]}</h1>

      {step === 'program' ? (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {t('workouts.setup.text')}
          </p>
          <ProgramChoiceStep value={choice} onChange={choose} allowNone />
        </div>
      ) : null}

      {step === 'schedule' ? <ScheduleStep state={program} /> : null}

      {step === 'weight' ? (
        <div className="space-y-2">
          <Label htmlFor="body-weight">{t('workouts.setup.weightLabel')}</Label>
          <Input
            id="body-weight"
            inputMode="decimal"
            autoComplete="off"
            value={weightText}
            onChange={(event) => setWeightText(event.target.value)}
            className="w-32"
            aria-invalid={weight === null}
          />
          <p
            className={
              weight === null
                ? 'text-sm text-destructive'
                : 'text-sm text-muted-foreground'
            }
          >
            {weight === null
              ? t('workouts.setup.weightInvalid', {
                  min: WEIGHT_MIN,
                  max: WEIGHT_MAX,
                })
              : t('workouts.setup.weightHint')}
          </p>
        </div>
      ) : null}

      {finish.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, finish.error)}
        </p>
      ) : null}

      <div className="flex justify-between gap-2">
        <Button
          variant="secondary"
          // A started program is not started again: no way back to its steps.
          disabled={index === 0 || started}
          onClick={back}
        >
          {t('common.back')}
        </Button>
        {step === 'program' ? (
          <Button
            disabled={choice === null}
            onClick={() =>
              setStep(choice?.kind === 'none' ? 'weight' : 'schedule')
            }
          >
            {t('common.next')}
          </Button>
        ) : null}
        {step === 'schedule' ? (
          <Button
            disabled={!readyToStart(program) || start.isPending}
            onClick={() => {
              if (choice && choice.kind !== 'none') {
                start.mutate(choice)
              }
            }}
          >
            {t('workouts.add.start')}
          </Button>
        ) : null}
        {step === 'weight' ? (
          <Button
            disabled={weight === null}
            pending={finish.isPending}
            onClick={() => finish.mutate(true)}
          >
            {t('onboarding.finish')}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
