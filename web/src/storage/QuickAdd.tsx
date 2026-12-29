import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Block } from '@/components/Block'
import { SuggestField } from '@/components/SuggestField'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { NAME_MAX } from './limits'
import { useItemNames } from './useItemNames'

/** One line for anything in words. What is typed is on the list at once, and a form opens
 * over it; with nothing typed only an empty form. */
export function QuickAdd({
  label,
  submitLabel,
  plain,
  pending,
  error,
  onAdd,
  children,
}: {
  label: string
  submitLabel: string
  /** On the colour of an empty page, not on a white block. */
  plain: boolean
  pending: boolean
  error: unknown
  /** The field empties once `done` is called. */
  onAdd: (words: string, done: () => void) => void
  /** The form that opens. */
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const [text, setText] = useState('')
  const words = text.trim()
  const items = useItemNames(words)
  return (
    <Block className={plain ? 'bg-transparent pb-0' : undefined}>
      <form
        noValidate
        className="flex items-end gap-3"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          if (!pending) onAdd(words, () => setText(''))
        }}
      >
        <SuggestField
          className="flex-1"
          label={label}
          names={items.map(({ name }) => name)}
          value={text}
          maxLength={NAME_MAX}
          enterKeyHint="done"
          onChange={setText}
        />
        <Button
          type="submit"
          aria-label={submitLabel}
          aria-haspopup="dialog"
          disabled={!online}
          pending={pending}
        >
          {s('shopping.addShort')}
        </Button>
      </form>
      {children}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
    </Block>
  )
}
