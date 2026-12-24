import { useTranslation } from 'react-i18next'
import {
  useListPlanShifts,
  useShiftPlan,
  useUndoPlanShift,
  type PlanShiftResponse,
} from '@/api/generated'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useRefreshWorkouts } from './cache'
import { dateText } from './format'
import type { TrainingProgram } from './kinds'

/** Moving an active program's plan a week back or forward, and the history of moves. */
export function PlanShifts({ program }: { program: TrainingProgram }) {
  const { t } = useTranslation()
  const refresh = useRefreshWorkouts()
  const history = useListPlanShifts(program.id)
  const shift = useShiftPlan({ mutation: { onSuccess: () => refresh() } })
  const undo = useUndoPlanShift({ mutation: { onSuccess: () => refresh() } })
  const move = (action: 'back' | 'forward') =>
    shift.mutate({ programId: program.id, data: { action } })
  const busy = shift.isPending || undo.isPending
  const error = shift.error ?? undo.error
  const items = history.data?.items ?? []

  return (
    <section aria-labelledby="shifts-heading" className="space-y-3">
      <h2 id="shifts-heading" className="text-lg font-medium">
        {t('workouts.shifts.title')}
      </h2>
      <p className="text-sm text-muted-foreground">
        {t('workouts.shifts.hint')}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={busy || program.position.sequence === 0}
          onClick={() => move('back')}
        >
          {t('workouts.shifts.back')}
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => move('forward')}
        >
          {t('workouts.shifts.forward')}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
      {items.length > 0 ? (
        <ul
          aria-label={t('workouts.shifts.history')}
          className="divide-y rounded-xl border"
        >
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3"
            >
              <ShiftText item={item} />
              {item.undoable ? (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    undo.mutate({ programId: program.id, shiftId: item.id })
                  }
                >
                  {t('workouts.shifts.undo')}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

function ShiftText({ item }: { item: PlanShiftResponse }) {
  const { t, i18n } = useTranslation()
  const moved = Math.abs(item.workouts)
  let text: string
  if (item.kind === 'manual') {
    text =
      item.workouts < 0
        ? t('workouts.shifts.movedBack', { count: moved })
        : t('workouts.shifts.movedForward', { count: moved })
  } else if (item.workouts === 0) {
    text = t('workouts.shifts.breakKept', { count: item.break_days ?? 0 })
  } else {
    text = t('workouts.shifts.breakBack', {
      count: item.break_days ?? 0,
      workouts: moved,
    })
  }
  return (
    <span className="space-x-2">
      <span>{text}</span>
      <span className="text-sm text-muted-foreground">
        {dateText(item.date, i18n.language)}
      </span>
    </span>
  )
}
