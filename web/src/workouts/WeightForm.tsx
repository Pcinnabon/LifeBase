import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePutBodyWeight } from '@/api/generated'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/i18n/errors'
import {
  parseWeight,
  WEIGHT_MAX,
  WEIGHT_MIN,
  weightInputText,
} from './bodyWeight'
import { useRefreshWeights } from './cache'

interface WeightFormProps {
  /** The member's today (from the API), the latest day a weight can have. */
  today: string
  /** The day to start with; today if not given. */
  day?: string
  /** The weight already recorded for that day, if any. */
  kg?: number
  /** Lets the member pick another day (the weight page); the card records today. */
  pickDay?: boolean
  onSaved?: () => void
}

/** Records the weight of a day; a second weight for the same day replaces the first. */
export function WeightForm({
  today,
  day = today,
  kg,
  pickDay = false,
  onSaved,
}: WeightFormProps) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const refresh = useRefreshWeights()
  const [chosenDay, setChosenDay] = useState(day)
  const [text, setText] = useState(
    kg === undefined ? '' : weightInputText(kg, i18n.language),
  )
  const [saved, setSaved] = useState(false)
  const put = usePutBodyWeight({
    mutation: {
      onSuccess: () => {
        setSaved(true)
        void refresh()
        onSaved?.()
      },
    },
  })
  const weight = parseWeight(text)
  const dayValid = chosenDay !== '' && chosenDay <= today

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (typeof weight === 'number' && dayValid) {
      put.mutate({ day: chosenDay, data: { weight_kg: weight } })
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        {pickDay ? (
          <div className="space-y-1">
            <Label htmlFor={`${id}-day`}>{t('workouts.weight.dayLabel')}</Label>
            <Input
              id={`${id}-day`}
              type="date"
              max={today}
              value={chosenDay}
              onChange={(event) => {
                setChosenDay(event.target.value)
                setSaved(false)
              }}
              className="w-44"
            />
          </div>
        ) : null}
        <div className="space-y-1">
          <Label htmlFor={`${id}-kg`}>
            {pickDay
              ? t('workouts.weight.weightLabel')
              : t('workouts.weight.todayLabel')}
          </Label>
          <Input
            id={`${id}-kg`}
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setSaved(false)
            }}
            className="w-28"
            aria-invalid={weight === null}
          />
        </div>
        <Button
          type="submit"
          disabled={typeof weight !== 'number' || !dayValid || put.isPending}
        >
          {t('workouts.weight.save')}
        </Button>
      </div>
      {weight === null ? (
        <p className="text-sm text-destructive">
          {t('workouts.setup.weightInvalid', {
            min: WEIGHT_MIN,
            max: WEIGHT_MAX,
          })}
        </p>
      ) : null}
      {put.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, put.error)}
        </p>
      ) : null}
      {saved && !put.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t('workouts.weight.saved')}
        </p>
      ) : null}
    </form>
  )
}
