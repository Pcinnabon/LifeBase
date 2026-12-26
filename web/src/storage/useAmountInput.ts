import { useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { StockUnit } from '@/api/generated'
import { parseAmount } from './amounts'

/** The text of a field with an amount. A wrong one is named once the member leaves the
 * field or tries to save. An empty field is no amount, which can be all right. */
export function useAmountInput(unit: StockUnit, start: number | null = null) {
  const { t } = useTranslation('storage')
  const [initial] = useState(() => (start === null ? '' : String(start)))
  const [text, setText] = useState(initial)
  const [checked, setChecked] = useState(false)
  const amount = parseAmount(text, unit, t)
  const ok = amount !== null || text.trim() === ''
  return {
    amount,
    ok,
    changed: text !== initial,
    parse: (typed: string) => parseAmount(typed, unit, t),
    set: (value: number | null) => {
      setText(value === null ? '' : String(value))
      setChecked(false)
    },
    field: {
      value: text,
      inputMode: 'decimal',
      autoComplete: 'off',
      onChange: ({ target }: ChangeEvent<HTMLInputElement>) => {
        setText(target.value)
        setChecked(false)
      },
      onBlur: () => setChecked(true),
      error:
        checked && !ok
          ? unit === 'pcs'
            ? t('item.badNumber')
            : t('item.badAmount', { big: t(`unit.big.${unit}`) })
          : undefined,
    },
  } as const
}
