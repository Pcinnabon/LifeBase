import { ArrowRight } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { StockUnit } from '@/api/generated'
import { Field } from '@/components/Field'
import { cn } from '@/lib/utils'
import { rangeText } from './amounts'
import type { useEnoughInput } from './useEnoughInput'

/** From the minimum to the maximum, with one sentence under both: when the item goes to
 * the list and how much is bought then. */
export function RangeFields({
  input,
  unit,
  pack,
  byOrder,
}: {
  input: ReturnType<typeof useEnoughInput>
  unit: StockUnit
  /** With a size both are counted in packages of it. */
  pack: number | null
  byOrder: boolean
}) {
  const { t, i18n } = useTranslation('storage')
  const id = useId()
  const { enough, minimum, total, least, isOver, typedUnit } = input
  const unitName = t(`unit.names.${typedUnit}`)
  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3">
        <Field
          {...minimum}
          label={`${t('buy.minimum')}, ${unitName}`}
          {...(isOver ? { 'aria-invalid': true, 'aria-describedby': id } : {})}
          onFocus={({ target }) => target.select()}
        />
        <ArrowRight
          aria-hidden="true"
          className="mt-7 size-5 text-muted-foreground"
        />
        <Field
          {...enough.field}
          label={`${t('buy.maximum')}, ${unitName}`}
          onFocus={({ target }) => target.select()}
        />
      </div>
      <p
        id={id}
        role="status"
        className={cn(
          'text-sm/5',
          isOver ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        {isOver
          ? t('buy.over')
          : rangeText(
              { minimum: least, enough: total, unit, pack, byOrder },
              t,
              i18n.language,
            )}
      </p>
    </div>
  )
}
