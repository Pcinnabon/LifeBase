import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDeleteBodyWeightGoal, usePutBodyWeightGoal } from '@/api/generated'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/i18n/errors'
import {
  kgNumber,
  parseWeight,
  WEIGHT_MAX,
  WEIGHT_MIN,
  weightInputText,
} from './bodyWeight'
import { useRefreshWeights } from './cache'

/**
 * The optional goal weight: members who want one set it here, the others never need to
 * look at it.
 */
export function WeightGoal({ goalKg }: { goalKg: number | null }) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const refresh = useRefreshWeights()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const put = usePutBodyWeightGoal({
    mutation: {
      onSuccess: () => {
        setEditing(false)
        void refresh()
      },
    },
  })
  const remove = useDeleteBodyWeightGoal({
    mutation: { onSuccess: () => void refresh() },
  })
  const weight = parseWeight(text)
  const error = put.error ?? remove.error

  const startEditing = () => {
    setText(goalKg === null ? '' : weightInputText(goalKg, i18n.language))
    setEditing(true)
  }

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-2">
      <h2 id={`${id}-title`} className="text-lg font-medium">
        {t('workouts.weight.goalTitle')}
      </h2>
      {editing ? (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (typeof weight === 'number') {
              put.mutate({ data: { weight_kg: weight } })
            }
          }}
        >
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor={`${id}-kg`}>
                {t('workouts.weight.goalLabel')}
              </Label>
              <Input
                id={`${id}-kg`}
                inputMode="decimal"
                autoComplete="off"
                value={text}
                onChange={(event) => setText(event.target.value)}
                className="w-28"
                aria-invalid={weight === null}
              />
            </div>
            <Button
              type="submit"
              disabled={typeof weight !== 'number'}
              pending={put.isPending}
            >
              {t('workouts.weight.save')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditing(false)}
            >
              {t('common.cancel')}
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
        </form>
      ) : goalKg === null ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            {t('workouts.weight.goalText')}
          </p>
          <Button variant="secondary" onClick={startEditing}>
            {t('workouts.weight.setGoal')}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-medium tabular-nums">
            {t('workouts.weight.kg', {
              weight: kgNumber(goalKg, i18n.language),
            })}
          </span>
          <Button size="sm" variant="secondary" onClick={startEditing}>
            {t('workouts.weight.changeGoal')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            {t('workouts.weight.removeGoal')}
          </Button>
        </div>
      )}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
    </section>
  )
}
