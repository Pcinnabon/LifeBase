import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { ScheduleFields } from '../ScheduleFields'
import type { PlanPlaceOf } from './draft'

/** The member's next workout before and after the edit. */
export interface PlanChange {
  before: PlanPlaceOf
  after: PlanPlaceOf
}

function placeName(place: PlanPlaceOf): string {
  const workout =
    place.variantName === place.dayTypeName
      ? place.dayTypeName
      : `${place.dayTypeName} · ${place.variantName}`
  return `“${workout}” (${place.phaseName})`
}

/**
 * Before an edited program is saved: says how the next workout changes, and asks for
 * new days when the program's workouts per week changed (`workoutsPerWeek` is then the
 * new count).
 */
export function SaveEditDialog({
  change,
  workoutsPerWeek,
  weekdays,
  pending,
  error,
  onCancel,
  onSave,
}: {
  change: PlanChange | null
  workoutsPerWeek: number | null
  weekdays: number[]
  pending: boolean
  error: unknown
  onCancel: () => void
  onSave: (weekdays: number[] | undefined) => void
}) {
  const { t } = useTranslation()
  const [schedule, setSchedule] = useState({ weekdays, startDate: '' })
  const fits =
    workoutsPerWeek === null || schedule.weekdays.length === workoutsPerWeek
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onCancel())}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>{t('workouts.editor.saveTitle')}</DialogTitle>
          {change ? (
            <DialogDescription>
              {t('workouts.editor.placeMoves', {
                before: placeName(change.before),
                after: placeName(change.after),
              })}
            </DialogDescription>
          ) : null}
        </DialogHeader>
        {workoutsPerWeek === null ? null : (
          <div className="space-y-3">
            <p className="text-sm">
              {t('workouts.editor.newDays', { count: workoutsPerWeek })}
            </p>
            <ScheduleFields
              value={schedule}
              onChange={setSchedule}
              workoutsPerWeek={workoutsPerWeek}
              showStartDate={false}
            />
          </div>
        )}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            disabled={!fits}
            pending={pending}
            onClick={() =>
              onSave(workoutsPerWeek === null ? undefined : schedule.weekdays)
            }
          >
            {t('workouts.editor.saveAnyway')}
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
