import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Field } from '@/components/Field'
import { ORDER_URL_MAX } from './limits'
import { linkOf } from './orders'
import { ShopLink } from './ShopLink'

/** An address of a shop, and the way there. A wrong one is named once the member leaves
 * the field. */
export function LinkField({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const { t } = useTranslation('storage')
  const [checked, setChecked] = useState(false)
  const url = linkOf(value)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-1">
      <Field
        label={t('orders.link')}
        value={value}
        maxLength={ORDER_URL_MAX}
        inputMode="url"
        autoComplete="off"
        autoCapitalize="none"
        error={
          checked && !url && value.trim() ? t('orders.wrongLink') : undefined
        }
        onChange={({ target }) => {
          setChecked(false)
          onChange(target.value)
        }}
        onBlur={() => setChecked(true)}
      />
      {url ? <ShopLink url={url} /> : null}
    </div>
  )
}
