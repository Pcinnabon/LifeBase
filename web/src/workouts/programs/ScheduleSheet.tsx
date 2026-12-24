import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/session'
import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { todayIn, weekdayName, WEEKDAYS } from '../format'

export interface Schedule {
  weekdays: number[]
  start: string
}

/** The days of the week as a row of buttons. */
export function WeekdaysField({
  value,
  onChange,
}: {
  value: readonly number[]
  onChange: (days: number[]) => void
}) {
  const { t, i18n } = useTranslation('workouts')
  return (
    <div role="group" aria-label={t('schedule.days')} className="week-days">
      {WEEKDAYS.map((day) => {
        const on = value.includes(day)
        return (
          <button
            key={day}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(
                on
                  ? value.filter((item) => item !== day)
                  : [...value, day].toSorted((a, b) => a - b),
              )
            }
          >
            {weekdayName(day, i18n.language)}
          </button>
        )
      })}
    </div>
  )
}

/** On which days to train and from which day on. */
export function ScheduleSheet({
  weekdays,
  start,
  earliest,
  total,
  submit,
  startLabel,
  saving,
  error,
  onSave,
  onClose,
}: {
  weekdays: readonly number[]
  /** The date shown first. */
  start?: string
  /** A program that is in use changes from today on, not in the past. */
  earliest?: string
  /** The length of the program in workouts, to say how long it takes. */
  total?: number | null
  submit: string
  startLabel?: string
  saving: boolean
  error: unknown
  onSave: (schedule: Schedule) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const { timezone } = useCurrentUser()
  const [days, setDays] = useState<number[]>([...weekdays])
  const [date, setDate] = useState(start ?? todayIn(timezone))
  const early = !!earliest && date !== '' && date < earliest
  const valid = days.length > 0 && date !== '' && !early
  const weeks = total && days.length > 0 ? Math.ceil(total / days.length) : 0
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <DialogContent sheet aria-describedby={undefined}>
        <form
          noValidate
          className="grid grid-cols-[minmax(0,1fr)] gap-4"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            event.stopPropagation()
            if (valid && !saving) onSave({ weekdays: days, start: date })
          }}
        >
          <DialogTitle>{s('schedule.title')}</DialogTitle>
          <Field
            type="date"
            label={startLabel ?? s('schedule.start')}
            value={date}
            min={earliest}
            error={early ? s('schedule.tooEarly') : undefined}
            onChange={({ target }) => setDate(target.value)}
          />
          <WeekdaysField value={days} onChange={setDays} />
          <p className="text-sm/5 text-muted-foreground">
            {days.length === 0
              ? s('schedule.noDays')
              : weeks > 0
                ? s('schedule.length', {
                    count: weeks,
                    workouts: s('document.workouts', { count: total ?? 0 }),
                  })
                : null}
          </p>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(t, error)}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={!valid} pending={saving}>
              {submit}
            </Button>
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={saving}>
                {t('common.cancel')}
              </Button>
            </DialogClose>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
