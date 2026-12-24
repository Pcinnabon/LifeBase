import { Plus, Trash2 } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Choices } from '@/components/Choices'
import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { MAX_SETS } from '../limits'
import {
  addSet,
  isRestValid,
  timeInput,
  wrongField,
  type LoadText,
  type SetText,
} from './loadText'

/** The load of an exercise: a row for each set, then what holds for all of them. */
export function LoadTable({
  load,
  onChange,
}: {
  load: LoadText
  onChange: (load: LoadText) => void
}) {
  const { t } = useTranslation('workouts')
  const head = useId()
  const { timed, sets } = load
  const change = (index: number, part: Partial<SetText>) =>
    onChange({
      ...load,
      sets: sets.map((set, i) => (i === index ? { ...set, ...part } : set)),
    })
  const wrong = sets.map((set) => wrongField(set, timed))
  const amount = t(timed ? 'exercise.time' : 'exercise.reps')
  return (
    <>
      <Choices
        label={t('exercise.measure')}
        options={[
          { value: 'reps', label: t('exercise.reps') },
          { value: 'time', label: t('exercise.time') },
        ]}
        value={timed ? 'time' : 'reps'}
        onChange={(value) => onChange({ ...load, timed: value === 'time' })}
      />
      <div role="table" aria-label={t('exercise.sets')} className="set-table">
        <div role="row" className="text-[0.8125rem] text-muted-foreground">
          <span role="columnheader">{t('exercise.set')}</span>
          <span role="columnheader" id={`${head}-amount`}>
            {amount}
          </span>
          <span role="columnheader">{t('exercise.weight')}</span>
          <span />
        </div>
        {sets.map((set, index) => {
          const number = index + 1
          const label = (name: string) => `${name} · ${number}`
          return (
            <div key={index} role="row" data-set="">
              <b role="rowheader">{number}</b>
              <input
                aria-label={label(amount)}
                aria-invalid={wrong[index] === 'load' || undefined}
                inputMode="numeric"
                autoComplete="off"
                value={timed ? set.time : set.reps}
                onFocus={(event) => event.target.select()}
                onChange={({ target }) =>
                  change(
                    index,
                    timed
                      ? { time: timeInput(target.value) }
                      : { reps: target.value },
                  )
                }
              />
              <input
                aria-label={label(t('exercise.weight'))}
                aria-invalid={wrong[index] === 'weight' || undefined}
                inputMode="decimal"
                autoComplete="off"
                value={set.weight}
                onFocus={(event) => event.target.select()}
                onChange={({ target }) =>
                  change(index, { weight: target.value })
                }
              />
              {sets.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('exercise.removeSet', { number })}
                  onClick={() =>
                    onChange({
                      ...load,
                      sets: sets.filter((_, i) => i !== index),
                    })
                  }
                >
                  <Trash2 />
                </Button>
              ) : (
                <span />
              )}
              {set.source?.note ? (
                <small className="col-span-full pb-2 text-sm/5 text-muted-foreground">
                  {set.source.note}
                </small>
              ) : null}
            </div>
          )
        })}
      </div>
      {sets.length < MAX_SETS ? (
        <Button
          type="button"
          variant="secondary"
          onClick={() => onChange(addSet(load))}
        >
          <Plus />
          {t('exercise.addSet')}
        </Button>
      ) : null}
      <p
        aria-live="polite"
        className={cn(
          'text-sm/5',
          wrong.some(Boolean) ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        {wrong.includes('load')
          ? t(timed ? 'exercise.wrongTime' : 'exercise.wrongReps')
          : wrong.includes('weight')
            ? t('exercise.wrongWeight')
            : t(timed ? 'exercise.zeroTime' : 'exercise.zeroReps')}
      </p>
      <Field
        label={t('exercise.rest')}
        inputMode="numeric"
        autoComplete="off"
        value={load.rest}
        error={isRestValid(load.rest) ? undefined : t('exercise.wrongRest')}
        onFocus={(event) => event.target.select()}
        onChange={({ target }) =>
          onChange({ ...load, rest: timeInput(target.value) })
        }
      />
      <CheckRow
        checked={load.perSide}
        onChange={(perSide) => onChange({ ...load, perSide })}
      >
        {t('load.perSide')}
      </CheckRow>
    </>
  )
}

/** A choice of yes or no as a whole row. */
export function CheckRow({
  checked,
  onChange,
  disabled,
  children,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  children: string
}) {
  return (
    <label className="flex min-h-12 items-center gap-4 text-base font-medium">
      <Checkbox
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => onChange(next === true)}
      />
      {children}
    </label>
  )
}
