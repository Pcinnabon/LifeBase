import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetWorkoutCalendar, useMarkMissedDays } from '@/api/generated'
import { Choices } from '@/components/Choices'
import { Field } from '@/components/Field'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useRefreshWorkouts } from '../cache'
import { addDays } from '../calendarDates'
import { isMissed, REASONS, type Reason } from '../calendarStatus'
import { ProgramChoice } from '../ProgramChoice'

/** The API marks a year at most. */
const MAX_DAYS = 366
const NONE = 'none'

/** One reason for every missed day of a period: a trip, an illness. */
export function PeriodSheet({
  day,
  today,
  programs,
  onClose,
}: {
  /** The day the member looks at: the period starts there. */
  day: string
  today: string
  programs: readonly { id: string; name: string }[]
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const { t: home } = useTranslation('today')
  const refresh = useRefreshWorkouts()
  const [from, setFrom] = useState(day < today ? day : today)
  const [to, setTo] = useState(day < today ? day : today)
  const [program, setProgram] = useState<string | null>(null)
  const [reason, setReason] = useState<Reason | typeof NONE>(REASONS[0])
  const wrong =
    from === '' || to === ''
      ? s('bulk.dates')
      : from > to
        ? s('bulk.order')
        : to > today
          ? s('bulk.future')
          : addDays(from, MAX_DAYS) <= to
            ? s('bulk.long')
            : null
  const calendar = useGetWorkoutCalendar(
    { from, to },
    { query: { enabled: !wrong } },
  )
  const missed = wrong
    ? undefined
    : calendar.data?.entries.filter(
        ({ day: date, status, program_id }) =>
          // Today is marked too: whoever is ill does not wait for the evening.
          (isMissed(status) || (status === 'planned' && date === today)) &&
          (program
            ? program_id === program
            : programs.some(({ id }) => id === program_id)),
      ).length
  const mark = useMarkMissedDays({
    mutation: {
      onSuccess: ({ changed }) => {
        onClose()
        showToast({
          text: s('bulk.done', { count: changed }),
          section: 'workouts',
        })
        return refresh()
      },
    },
  })
  const save = (event: FormEvent) => {
    event.preventDefault()
    if (!missed || mark.isPending) return
    mark.mutate({
      data: {
        from,
        to,
        program_id: program,
        status: reason === NONE ? null : reason,
      },
    })
  }
  const error = mark.error ?? calendar.error
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent sheet aria-describedby={undefined}>
        <form
          noValidate
          className="grid grid-cols-[minmax(0,1fr)] gap-4"
          onSubmit={save}
        >
          <DialogTitle>{s('bulk.title')}</DialogTitle>
          <div className="grid grid-cols-2 gap-3">
            <Field
              type="date"
              label={s('bulk.from')}
              value={from}
              max={today}
              onChange={({ target }) => setFrom(target.value)}
            />
            <Field
              type="date"
              label={s('bulk.to')}
              value={to}
              min={from}
              max={today}
              onChange={({ target }) => setTo(target.value)}
            />
          </div>
          <ProgramChoice
            programs={programs}
            value={program}
            onChange={setProgram}
          />
          <p
            role="status"
            className={wrong ? 'text-sm text-destructive' : 'font-bold'}
          >
            {wrong ??
              (missed === undefined
                ? s('bulk.counting')
                : missed === 0
                  ? s('bulk.none')
                  : s('bulk.reason', { count: missed }))}
          </p>
          <Choices
            label={s('calendar.reason')}
            options={[
              ...REASONS.map((value) => ({
                value,
                label: home(`reasons.${value}`),
              })),
              { value: NONE, label: s('bulk.noReason') },
            ]}
            value={reason}
            onChange={setReason}
          />
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(t, error)}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={!missed} pending={mark.isPending}>
              {s('bulk.submit')}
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
