import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '@/i18n/errors'
import { NoteField } from './NoteField'
import { Button } from './ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from './ui/dialog'

/** A field for an assistant's answer, not the clipboard: every browser lets a person
 * paste, few let a page read. */
export function PasteSheet({
  title,
  text: explanation,
  label,
  submit,
  pending,
  error,
  onCheck,
  onClose,
}: {
  title: string
  text: string
  label: string
  /** The word on the button. */
  submit: string
  pending: boolean
  error: unknown
  onCheck: (text: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent sheet>
        <form
          noValidate
          className="grid grid-cols-[minmax(0,1fr)] gap-4"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            if (text.trim() && !pending) onCheck(text)
          }}
        >
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{explanation}</DialogDescription>
          <NoteField
            label={label}
            value={text}
            autoFocus
            spellCheck={false}
            className="max-h-60 min-h-28 pt-7 pb-3"
            onChange={({ target }) => setText(target.value)}
          />
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(t, error)}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={!text.trim()} pending={pending}>
              {submit}
            </Button>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                {t('common.cancel')}
              </Button>
            </DialogClose>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
