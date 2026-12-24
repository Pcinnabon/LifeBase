import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useDeleteBodyWeight,
  useGetBodyWeightStats,
  type BodyWeightResponse,
} from '@/api/generated'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { pastDayText } from '@/workouts/format'
import { useWeightInput } from './useWeightInput'
import { kgNumber, useRefreshWeights, useSaveWeight } from './weight'

/** The entry of a weight: a new one, or a record to correct or delete. */
export function WeightSheet({
  today,
  day: given = today,
  record,
  hint,
  onClose,
}: {
  /** The member's today (from the API): the last day a weight can have. */
  today: string
  /** The day of a new weight, until the member picks another. */
  day?: string
  record?: BodyWeightResponse
  /** Under the weight, for example the last one. */
  hint?: string
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const { language } = i18n
  const start = record?.date ?? given
  const [day, setDay] = useState(start)
  const [deleting, setDeleting] = useState(false)
  const weight = useWeightInput(record?.weight_kg)
  const save = useSaveWeight(onClose)
  const other = useRecordOf(
    day,
    day !== record?.date && (day !== start || start !== today),
  )
  const dayError =
    day === '' ? t('weight.noDate') : day > today ? t('weight.future') : null
  const submit = () => {
    const kg = weight.check()
    if (kg === null || dayError || save.isPending) return
    save.mutate({
      day,
      data: { weight_kg: kg, ...(record ? { moved_from: record.date } : {}) },
    })
  }
  return (
    <GuardedSheet
      changed={weight.changed || day !== start}
      text={t('weight.unsaved')}
      canSave={weight.kg !== null && !dayError}
      saving={save.isPending}
      onSave={submit}
      onClose={onClose}
    >
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          event.stopPropagation()
          submit()
        }}
      >
        <DialogTitle>{t(record ? 'weight.change' : 'weight.add')}</DialogTitle>
        {save.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, save.error)}
          </p>
        ) : null}
        <Field
          type="date"
          label={t('weight.date')}
          value={day}
          max={today}
          error={dayError ?? undefined}
          hint={
            other === undefined
              ? undefined
              : t('weight.replaces', { weight: kgNumber(other, language) })
          }
          onChange={({ target }) => setDay(target.value)}
        />
        <Field {...weight.field} label={t('weight.label')} hint={hint} />
        <DialogFooter>
          <Button type="submit" pending={save.isPending}>
            {t('common.save')}
          </Button>
          {record ? (
            <Button
              type="button"
              variant="destructive"
              disabled={save.isPending}
              onClick={() => setDeleting(true)}
            >
              {t('weight.delete')}
            </Button>
          ) : null}
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={save.isPending}>
              {t('common.cancel')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </form>
      {record ? (
        <DeleteDialog
          record={record}
          today={today}
          open={deleting}
          onOpenChange={setDeleting}
          onDeleted={onClose}
        />
      ) : null}
    </GuardedSheet>
  )
}

/** The weight another day already has: saving would take its place. */
function useRecordOf(day: string, asked: boolean): number | undefined {
  const { data } = useGetBodyWeightStats(
    { period: 'all' },
    { query: { enabled: asked } },
  )
  return asked
    ? data?.points.find(({ date }) => date === day)?.weight_kg
    : undefined
}

function DeleteDialog({
  record,
  today,
  open,
  onOpenChange,
  onDeleted,
}: {
  record: BodyWeightResponse
  today: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted: () => void
}) {
  const { t, i18n } = useTranslation()
  const { language } = i18n
  const refresh = useRefreshWeights()
  const remove = useDeleteBodyWeight({
    mutation: {
      onSuccess: () => {
        onDeleted()
        return refresh()
      },
    },
  })
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('weight.deleteTitle')}
      text={`${pastDayText(record.date, today, language)} · ${t('weight.kg', {
        weight: kgNumber(record.weight_kg, language),
      })}`}
      confirm={t('weight.delete')}
      pending={remove.isPending}
      error={remove.error}
      onConfirm={() => remove.mutate({ day: record.date })}
    />
  )
}
