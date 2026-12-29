import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { moneyInput, parseMoney } from './money'

/** The text of a field with a sum. A wrong one is named once the member leaves the field
 * or tries to save. `optional` lets it stay empty. */
export function useMoneyInput(start: number | null = null, optional = false) {
  const { t, i18n } = useTranslation('expenses')
  const [initial] = useState(() =>
    start === null ? '' : moneyInput(start, i18n.language),
  )
  const [text, setText] = useState(initial)
  const [checked, setChecked] = useState(false)
  const minor = parseMoney(text)
  const ok = minor !== null || (optional && text.trim() === '')
  return {
    /** Null until it is a sum, and when an optional one is empty. */
    minor,
    ok,
    changed: text !== initial,
    clear: () => {
      setText('')
      setChecked(false)
    },
    /** Before saving: says what is wrong, if anything is. */
    check: () => {
      setChecked(true)
      return ok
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
      error: checked && !ok ? t('fields.badSum') : undefined,
    },
  } as const
}
