import { useTranslation } from 'react-i18next'
import {
  useMarkMissedDays,
  useStartWorkout,
  type CalendarEntry,
} from '@/api/generated'
import { ChoiceRow } from '@/components/Choices'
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
import { reasonDetail, REASONS, type Reason } from '../calendarStatus'
import { dayMonthText } from '../format'

/** Why a day was missed. A tap on the reason it already has takes it away. */
export function ReasonSheet({
  entry,
  today,
  onClose,
}: {
  entry: CalendarEntry
  today: string
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const { t: day } = useTranslation('today')
  const refresh = useRefreshWorkouts()
  const done = {
    mutation: {
      onSuccess: () => {
        onClose()
        return refresh()
      },
    },
  }
  const mark = useMarkMissedDays(done)
  const log = useStartWorkout(done)
  const busy = mark.isPending || log.isPending
  const error = mark.error ?? log.error
  const choose = (reason: Reason) => {
    log.reset()
    mark.mutate({
      data: {
        from: entry.day,
        to: entry.day,
        program_id: entry.program_id,
        status: reason === entry.status ? null : reason,
      },
    })
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent sheet aria-describedby={undefined}>
        <DialogTitle>
          {/* A space that does not break: a new line never starts with the dot. */}
          {`${entry.program_name}\u00a0· ${dayMonthText(entry.day, i18n.language)}`}
        </DialogTitle>
        <div
          role="group"
          aria-label={s('calendar.reason')}
          className="-mx-3 grid gap-1"
        >
          {REASONS.map((reason) => (
            <ChoiceRow
              key={reason}
              selected={
                mark.isPending
                  ? mark.variables.data.status === reason
                  : entry.status === reason
              }
              detail={reasonDetail(day, reason)}
              disabled={busy}
              onSelect={() => choose(reason)}
            >
              {day(`reasons.${reason}`)}
            </ChoiceRow>
          ))}
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        <DialogFooter>
          {entry.day < today ? (
            <Button
              variant="secondary"
              disabled={mark.isPending}
              pending={log.isPending}
              onClick={() => {
                mark.reset()
                log.mutate({
                  data: {
                    id: crypto.randomUUID(),
                    program_id: entry.program_id,
                    day: entry.day,
                  },
                })
              }}
            >
              {s('calendar.wasDone')}
            </Button>
          ) : null}
          <DialogClose asChild>
            <Button variant="ghost">{t('common.cancel')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
