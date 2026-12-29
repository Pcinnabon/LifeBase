import { useTranslation } from 'react-i18next'
import { Field } from '@/components/Field'
import { amountText } from './amounts'
import type { PackageInput } from './usePackageInput'

/** How many and how much is in one, with the sum of both under them. */
export function PackageFields({
  input: { unit, count, size, amount },
  mayBeSized = false,
}: {
  input: PackageInput
  /** Pieces may turn out to have a weight or a volume: says where to choose it. */
  mayBeSized?: boolean
}) {
  const { t, i18n } = useTranslation('storage')
  const counted = (
    <Field
      {...count.field}
      inputMode="numeric"
      label={t('pack.count')}
      hint={unit === 'pcs' && mayBeSized ? t('pack.sized') : undefined}
      onFocus={({ target }) => target.select()}
    />
  )
  if (unit === 'pcs') return counted
  const isMany = amount !== null && count.amount !== 1
  return (
    <div className="grid gap-1">
      <div className="grid grid-cols-2 items-start gap-3">
        {counted}
        <Field
          {...size.field}
          label={t(`pack.size.${unit}`)}
          hint={size.amount ? undefined : t(`pack.example.${unit}`)}
          onFocus={({ target }) => target.select()}
        />
      </div>
      {isMany ? (
        <p role="status" className="text-sm/5 text-muted-foreground">
          {t('pack.total', {
            amount: amountText(amount, unit, t, i18n.language),
          })}
        </p>
      ) : null}
    </div>
  )
}
