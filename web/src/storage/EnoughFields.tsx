import { useTranslation } from 'react-i18next'
import type { StockUnit } from '@/api/generated'
import { Field } from '@/components/Field'
import { amountText } from './amounts'
import type { useEnoughInput } from './useEnoughInput'

/** Enough at home and, once that is known, the minimum. */
export function EnoughFields({
  input,
  unit,
  pack,
  byOrder,
  isNew = false,
}: {
  input: ReturnType<typeof useEnoughInput>
  unit: StockUnit
  pack: number | null
  byOrder: boolean
  /** Of a new product: the minimum waits until there is something to be less than. */
  isNew?: boolean
}) {
  const { t, i18n } = useTranslation('storage')
  const { enough, minimum, total, isOver, isSuggested, typedUnit } = input
  const unitName = t(`unit.names.${typedUnit}`)
  const text = (amount: number) => amountText(amount, unit, t, i18n.language)
  const when = t(byOrder ? 'buy.orderMinimumHint' : 'buy.minimumHint')
  return (
    <>
      <Field
        {...enough.field}
        label={`${t('buy.enough')}, ${unitName}`}
        hint={
          pack && total
            ? t('buy.packs', { size: text(pack), total: text(total) })
            : t(isNew ? 'buy.newHint' : 'buy.enoughHint')
        }
        onFocus={({ target }) => target.select()}
      />
      {isNew && !total ? null : (
        <Field
          {...minimum}
          label={`${t('buy.minimum')}, ${unitName}`}
          error={isOver ? t('buy.over') : minimum.error}
          hint={
            isSuggested
              ? `${t('buy.third')} ${when}`
              : `${when} ${t('buy.empty')}`
          }
          onFocus={({ target }) => target.select()}
        />
      )}
    </>
  )
}
