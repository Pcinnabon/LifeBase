import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { SHORT_NAME_LENGTH } from '../limits'
import type { StageDraft } from './draft'
import { CheckRow } from './LoadTable'

type StageWords = Pick<StageDraft, 'name' | 'required'>

/** The name of a stage and whether its sets decide if a workout counts. */
export function StageSheet({
  stage,
  onSave,
  onDelete,
  onClose,
}: {
  stage: StageWords
  onSave: (stage: StageWords) => void
  onDelete?: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const [name, setName] = useState(stage.name)
  const [required, setRequired] = useState(stage.required)
  const save = () => onSave({ name: name.trim(), required })
  return (
    <GuardedSheet
      changed={name !== stage.name || required !== stage.required}
      text={s('editor.unsavedStage')}
      canSave
      onSave={save}
      onClose={onClose}
    >
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          event.stopPropagation()
          save()
        }}
      >
        <DialogTitle>{s('editor.stage')}</DialogTitle>
        <Field
          label={s('editor.name')}
          value={name}
          maxLength={SHORT_NAME_LENGTH}
          autoComplete="off"
          onChange={({ target }) => setName(target.value)}
        />
        <CheckRow checked={required} onChange={setRequired}>
          {s('editor.countsField')}
        </CheckRow>
        <DialogFooter>
          <Button type="submit">{s('editor.done')}</Button>
          {onDelete ? (
            <Button type="button" variant="destructive" onClick={onDelete}>
              {s('editor.deleteStage')}
            </Button>
          ) : null}
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              {t('common.cancel')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </form>
    </GuardedSheet>
  )
}
