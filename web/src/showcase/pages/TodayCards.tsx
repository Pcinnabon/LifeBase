import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Scale, Undo2 } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { kgNumber, parseWeight } from '@/workouts/bodyWeight'

export const row =
  'flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4'
export const badge =
  'grid size-11 shrink-0 place-items-center rounded-md bg-tone-container font-bold text-on-tone-container'
export const action = 'h-11 px-4'

export function WeightEntry({
  number,
  save,
}: {
  number: ReactNode
  save: (kg: number) => void
}) {
  const { t, i18n } = useTranslation('showcase')
  const [value, set] = useState('')
  const [invalid, warn] = useState(false)
  return (
    <form
      data-section="health"
      className={row}
      onSubmit={(event) => {
        event.preventDefault()
        const weight = parseWeight(value)
        if (weight == null) warn(true)
        else save(weight)
      }}
    >
      <span className={badge}>
        <Scale />
      </span>
      <div className="min-w-28 flex-1">
        <strong>
          {number} {t('day.weight')}
        </strong>
        <p className="text-sm text-muted-foreground">
          {t('day.yesterday', { kg: kgNumber(72.6, i18n.language) })}
        </p>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <Input
          aria-label={t('day.weight')}
          className="w-24 text-center"
          inputMode="decimal"
          placeholder={kgNumber(72.4, i18n.language)}
          value={value}
          aria-invalid={invalid}
          onChange={(e) => {
            set(e.target.value)
            warn(false)
          }}
        />
        {t('day.kg')}
        <Button className="size-12" aria-label={t('day.save')}>
          <Check />
        </Button>
      </div>
      {invalid && (
        <p className="w-full text-sm text-destructive" role="alert">
          {t('day.invalid')}
        </p>
      )}
    </form>
  )
}

export function SeriesCard({
  episode,
  change,
  undo,
}: {
  episode: number
  change: (step: number) => void
  undo: boolean
}) {
  const { t } = useTranslation('showcase')
  return (
    <article className={row}>
      <strong aria-live="polite">{t('day.episode', { episode })}</strong>
      <Button
        variant="secondary"
        className={action + ' ml-auto'}
        onClick={() => change(1)}
      >
        {t('day.next')}
      </Button>
      {undo && (
        <div className="flex w-full items-center justify-end gap-2 text-sm">
          <Button variant="ghost" onClick={() => change(-1)}>
            <Undo2 />
            {t('day.undo')}
          </Button>
        </div>
      )}
    </article>
  )
}
