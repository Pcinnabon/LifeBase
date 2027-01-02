import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  PlanImportance,
  PlanKind,
  PlanPlace,
  PlanWindow,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { ChoiceChip, Choices } from '@/components/Choices'
import { Field } from '@/components/Field'
import { TimeField } from '@/components/TimeField'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { lengthText } from './clock'
import type { Values } from './itemValues'

/** Lengths offered with one tap, in minutes. */
const LENGTHS = [10, 15, 30, 45, 60, 90, 120]

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-1">
      <legend className="text-sm text-muted-foreground">{title}</legend>
      {children}
    </fieldset>
  )
}

/** What an item is, when it stands and how it may be placed by itself. */
export function ItemForm({
  initial,
  own = true,
  fixedDay = false,
  pending,
  error,
  submit,
  onSubmit,
}: {
  initial: Values
  /** False for an item of another section: its name and kind are changed there. */
  own?: boolean
  /** The section plans the day: only the hour can be chosen. */
  fixedDay?: boolean
  pending: boolean
  error: unknown
  submit: string
  onSubmit: (values: Values) => void
}) {
  const { t: common } = useTranslation()
  const { t } = useTranslation('planner')
  const online = useOnline()
  const [values, setValues] = useState(initial)
  const [checked, setChecked] = useState(false)
  const set = (changes: Partial<Values>) =>
    setValues((before) => ({ ...before, ...changes }))
  const noTitle = !values.title.trim()
  const noDay = values.start !== null && values.day === null
  const lengths = LENGTHS.includes(values.duration_min)
    ? LENGTHS
    : [...LENGTHS, values.duration_min].sort((a, b) => a - b)
  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        setChecked(true)
        if (noTitle || noDay || pending) return
        onSubmit({
          ...values,
          title: values.title.trim(),
          note: values.note.trim(),
        })
      }}
    >
      {own ? (
        <Block>
          <Field
            label={t('form.title')}
            value={values.title}
            maxLength={200}
            autoComplete="off"
            error={checked && noTitle ? t('form.noTitle') : undefined}
            onChange={({ target }) => set({ title: target.value })}
          />
          <Field
            label={t('form.note')}
            value={values.note}
            maxLength={2000}
            onChange={({ target }) => set({ note: target.value })}
          />
          <Group title={t('form.kind')}>
            <div className="flex flex-wrap gap-1">
              {Object.values(PlanKind).map((kind) => (
                <ChoiceChip
                  key={kind}
                  selected={values.kind === kind}
                  onSelect={() => set({ kind })}
                >
                  {t(`kinds.${kind}`)}
                </ChoiceChip>
              ))}
            </div>
          </Group>
        </Block>
      ) : null}
      <Block title={t('form.when')}>
        <div className="grid grid-cols-2 gap-4">
          {fixedDay ? null : (
            <Field
              type="date"
              label={t('form.day')}
              value={values.day ?? ''}
              error={checked && noDay ? t('form.noDay') : undefined}
              onChange={({ target }) => set({ day: target.value || null })}
            />
          )}
          <TimeField
            label={t('form.start')}
            value={values.start ?? ''}
            onChange={(start) => set({ start: start || null })}
          />
        </div>
        <p className="text-sm/5 text-muted-foreground">
          {t(fixedDay ? 'form.fixedHint' : 'form.whenHint')}
        </p>
        {values.kind === 'reminder' ? null : (
          <Group title={t('form.length')}>
            <div className="flex flex-wrap gap-1">
              {lengths.map((minutes) => (
                <ChoiceChip
                  key={minutes}
                  selected={values.duration_min === minutes}
                  onSelect={() => set({ duration_min: minutes })}
                >
                  {lengthText(t, minutes)}
                </ChoiceChip>
              ))}
            </div>
          </Group>
        )}
      </Block>
      {values.start === null ? (
        <Block title={t('form.free')}>
          <Group title={t('form.window')}>
            <Choices
              label={t('form.window')}
              value={values.window}
              onChange={(window) => set({ window })}
              options={Object.values(PlanWindow).map((value) => ({
                value,
                label: t(`windows.${value}`),
              }))}
            />
          </Group>
          <Group title={t('form.importance')}>
            <Choices
              label={t('form.importance')}
              value={values.importance}
              onChange={(importance) => set({ importance })}
              options={Object.values(PlanImportance).map((value) => ({
                value,
                label: t(`importance.${value}`),
              }))}
            />
          </Group>
          <Group title={t('form.place')}>
            <Choices
              label={t('form.place')}
              value={values.place}
              onChange={(place) => set({ place })}
              options={Object.values(PlanPlace).map((value) => ({
                value,
                label: t(`places.${value}`),
              }))}
            />
          </Group>
          <Field
            type="date"
            label={t('form.due')}
            value={values.due_day ?? ''}
            onChange={({ target }) => set({ due_day: target.value || null })}
          />
        </Block>
      ) : null}
      <div className="grid gap-3 px-4 md:px-0">
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(common, error)}
          </p>
        ) : null}
        <Button type="submit" pending={pending} disabled={!online}>
          {submit}
        </Button>
      </div>
    </form>
  )
}
