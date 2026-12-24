import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useDeleteBodyWeightGoal, usePutBodyWeightGoal } from '@/api/generated'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useWeightInput } from './useWeightInput'
import { useRefreshWeights } from './weight'

/** The goal: a weight without a deadline, for those who want one. */
export function GoalSheet({
  goalKg,
  onClose,
}: {
  goalKg: number | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('health')
  const refresh = useRefreshWeights()
  const goal = useWeightInput(goalKg ?? undefined)
  const mutation = {
    onSuccess: () => {
      onClose()
      return refresh()
    },
  }
  const save = usePutBodyWeightGoal({ mutation })
  const remove = useDeleteBodyWeightGoal({ mutation })
  const busy = save.isPending || remove.isPending
  const error = save.error ?? remove.error
  const submit = () => {
    const kg = goal.check()
    if (kg !== null && !busy) save.mutate({ data: { weight_kg: kg } })
  }
  return (
    <GuardedSheet
      changed={goal.changed}
      text={s('goal.unsaved')}
      canSave={goal.kg !== null}
      saving={busy}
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
        <DialogTitle>{s('goal.title')}</DialogTitle>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        <Field {...goal.field} label={s('goal.label')} hint={s('goal.text')} />
        <DialogFooter>
          <Button type="submit" disabled={busy} pending={save.isPending}>
            {t('common.save')}
          </Button>
          {goalKg === null ? null : (
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              pending={remove.isPending}
              onClick={() => remove.mutate()}
            >
              {s('goal.remove')}
            </Button>
          )}
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={busy}>
              {t('common.cancel')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </form>
    </GuardedSheet>
  )
}
