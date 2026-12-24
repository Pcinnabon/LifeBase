import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Choices } from '@/components/Choices'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { NoteField } from '@/components/NoteField'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { DESCRIPTION_LENGTH, HINT_LENGTH, NAME_LENGTH } from '../limits'
import { newKey, type ExerciseDraft } from './draft'
import { CheckRow, LoadTable } from './LoadTable'
import { isLoadValid, loadOfText, loadText, NEW_LOAD } from './loadText'

type Version = 'full' | 'short'

/**
 * An exercise: what it is called, how much of it is done and how it is done. What was
 * typed is never lost without a question, however the sheet is closed.
 */
export function ExerciseSheet({
  exercise,
  shortVersion,
  submit,
  saving = false,
  error,
  onSave,
  onDelete,
  onClose,
}: {
  /** Null for a new one. */
  exercise: ExerciseDraft | null
  /** The workout can have a short version in the same list: whether a new exercise is in
   * it. Undefined where the short version is a list of its own, or none. */
  shortVersion?: boolean
  /** The word on the main button: "Done" in the editor, "Save" where it saves at once. */
  submit: string
  saving?: boolean
  /** Why it was not saved. */
  error?: unknown
  onSave: (exercise: ExerciseDraft) => void
  onDelete?: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const [first] = useState(() => ({
    name: exercise?.name ?? '',
    hint: exercise?.hint ?? '',
    description: exercise?.description ?? '',
    full: exercise ? loadText(exercise) : NEW_LOAD,
    short: exercise
      ? exercise.short && loadText(exercise.short)
      : shortVersion
        ? NEW_LOAD
        : null,
  }))
  const [form, setForm] = useState(first)
  const [version, setVersion] = useState<Version>('full')
  // The short version of a new exercise follows the full one until it is changed itself.
  const [own, setOwn] = useState(!!exercise)
  const change = (part: Partial<typeof form>) =>
    setForm((before) => ({ ...before, ...part }))
  const shown = version === 'short' && form.short ? form.short : form.full
  const valid =
    form.name.trim() !== '' &&
    isLoadValid(form.full) &&
    (!form.short || isLoadValid(form.short))
  const changed = JSON.stringify(form) !== JSON.stringify(first)
  const save = () => {
    if (!valid || saving) return
    onSave({
      key: exercise?.key ?? newKey(),
      name: form.name.trim(),
      hint: form.hint.trim(),
      description: form.description.trim(),
      ...loadOfText(form.full),
      short: form.short && loadOfText(form.short),
    })
  }
  const label = s(exercise ? 'exercise.title' : 'exercise.new')
  return (
    <GuardedSheet
      changed={changed}
      text={
        form.name.trim()
          ? s('exercise.unsavedNamed', { name: form.name.trim() })
          : s('exercise.unsaved')
      }
      canSave={valid}
      saving={saving}
      onSave={save}
      onClose={onClose}
    >
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          // A sheet opened from a form is inside it for React.
          event.stopPropagation()
          save()
        }}
      >
        <DialogTitle>{label}</DialogTitle>
        <Field
          label={s('exercise.name')}
          value={form.name}
          maxLength={NAME_LENGTH}
          autoComplete="off"
          autoFocus={!exercise}
          onChange={({ target }) => change({ name: target.value })}
        />
        {form.short ? (
          <Choices<Version>
            label={s('session.version')}
            options={[
              { value: 'full', label: s('exercise.full') },
              { value: 'short', label: s('exercise.short') },
            ]}
            value={version}
            onChange={setVersion}
          />
        ) : null}
        <LoadTable
          load={shown}
          onChange={(load) => {
            if (version === 'short') {
              setOwn(true)
              change({ short: load })
            } else {
              change(
                form.short && !own
                  ? { full: load, short: load }
                  : { full: load },
              )
            }
          }}
        />
        <Field
          label={s('exercise.hint')}
          value={form.hint}
          maxLength={HINT_LENGTH}
          autoComplete="off"
          onChange={({ target }) => change({ hint: target.value })}
        />
        <NoteField
          label={s('exercise.description')}
          value={form.description}
          maxLength={DESCRIPTION_LENGTH}
          onChange={({ target }) => change({ description: target.value })}
        />
        {shortVersion === undefined ? null : (
          <CheckRow
            checked={!!form.short}
            onChange={(on) => {
              if (!on) setVersion('full')
              change({ short: on ? form.full : null })
            }}
          >
            {s('exercise.inShort')}
          </CheckRow>
        )}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="submit" disabled={!valid} pending={saving}>
            {submit}
          </Button>
          {onDelete ? (
            <Button
              type="button"
              variant="destructive"
              disabled={saving}
              onClick={onDelete}
            >
              {s('exercise.delete')}
            </Button>
          ) : null}
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={saving}>
              {t('common.cancel')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </form>
    </GuardedSheet>
  )
}
