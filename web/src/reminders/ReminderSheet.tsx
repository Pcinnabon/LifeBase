import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useUpdateReminder,
  type ReminderRepeat,
  type ReminderResponse,
  type ReminderUpdate,
} from '@/api/generated'
import { Choices } from '@/components/Choices'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Tone } from '@/components/Tone'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useRefreshReminders } from './cache'
import { daysRange } from './rules'
import { useReminderWords } from './useReminderWords'

const REPEATS = ['weekly', 'biweekly', 'monthly'] as const

/** The longest every month has. */
const SHORTEST_MONTH = 28

/** When a kind of reminder comes: after how many days, or on which date and how often. */
export function ReminderSheet({
  reminder,
  today,
  onClose,
}: {
  reminder: ReminderResponse
  today: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: r } = useTranslation('reminders')
  const words = useReminderWords()
  const refresh = useRefreshReminders()
  const dated = reminder.trigger === 'repeating'
  const firstDay = [reminder.next_on, reminder.starts_on].find(
    (day) => day && day >= today,
  )
  const start = {
    days: String(reminder.days ?? ''),
    repeat: reminder.repeat ?? 'monthly',
    day: firstDay ?? today,
  }
  const [days, setDays] = useState(start.days)
  const [repeat, setRepeat] = useState<ReminderRepeat>(start.repeat)
  const [day, setDay] = useState(start.day)
  const { min, max } = daysRange(reminder)
  const count = /^\d+$/.test(days.trim()) ? Number(days) : NaN
  const right = dated ? day >= today : count >= min && count <= max
  const changed =
    days !== start.days || repeat !== start.repeat || day !== start.day
  const save = useUpdateReminder({
    mutation: {
      onSuccess: () => {
        onClose()
        return refresh()
      },
    },
  })
  const submit = () => {
    if (!right || save.isPending) return
    if (!changed) {
      onClose()
      return
    }
    const data: ReminderUpdate = dated
      ? { repeat, starts_on: day }
      : { days: count }
    save.mutate({ kind: reminder.kind, data })
  }
  const date = Number(day.slice(8))
  return (
    <Tone section={reminder.section}>
      <GuardedSheet
        changed={changed}
        text={r('unsaved')}
        canSave={right}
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
          <DialogTitle>{words.name(reminder.kind)}</DialogTitle>
          {save.error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(t, save.error)}
            </p>
          ) : null}
          {dated ? (
            <>
              <Choices
                label={r('repeat')}
                options={REPEATS.map((value) => ({ value, label: r(value) }))}
                value={repeat}
                onChange={setRepeat}
                disabled={save.isPending}
              />
              <Field
                type="date"
                label={r('startsOn')}
                value={day}
                min={today}
                required
                onChange={(event) => setDay(event.target.value)}
                hint={r(
                  repeat === 'monthly' && date > SHORTEST_MONTH
                    ? 'then.monthEnd'
                    : `then.${repeat}`,
                  { day: date },
                )}
                error={right ? undefined : r('dateError')}
              />
            </>
          ) : (
            <Field
              inputMode="numeric"
              autoComplete="off"
              label={r(reminder.trigger === 'records' ? 'daysBefore' : 'days')}
              value={days}
              onChange={(event) => setDays(event.target.value)}
              error={right ? undefined : r('daysError', { min, max })}
            />
          )}
          <DialogFooter>
            <Button type="submit" disabled={!right} pending={save.isPending}>
              {t('common.save')}
            </Button>
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={save.isPending}>
                {t('common.cancel')}
              </Button>
            </DialogClose>
          </DialogFooter>
        </form>
      </GuardedSheet>
    </Tone>
  )
}
