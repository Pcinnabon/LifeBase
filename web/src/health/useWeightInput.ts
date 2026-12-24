import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { kgNumber, parseWeight, WEIGHT_MAX, WEIGHT_MIN } from './weight'

/** The text of a weight field. A wrong value is named once the member leaves the field or
 * tries to save, not while they are still typing it. */
export function useWeightInput(start?: number) {
  const { t, i18n } = useTranslation()
  const [initial] = useState(() =>
    start === undefined ? '' : kgNumber(start, i18n.language),
  )
  const [text, setText] = useState(initial)
  const [checked, setChecked] = useState(false)
  const kg = parseWeight(text)
  return {
    /** Null until it is a weight. */
    kg,
    changed: text !== initial,
    /** Before saving: says what is wrong, if anything is. */
    check: () => {
      setChecked(true)
      return kg
    },
    field: {
      value: text,
      inputMode: 'decimal',
      autoComplete: 'off',
      onChange: ({ target }: React.ChangeEvent<HTMLInputElement>) => {
        setText(target.value)
        setChecked(false)
      },
      onBlur: () => setChecked(text.trim() !== ''),
      error:
        checked && kg === null
          ? t('weight.invalid', { min: WEIGHT_MIN, max: WEIGHT_MAX })
          : undefined,
    },
  } as const
}
