import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useUpdateReminder,
  type ReminderRepeat,
  type ReminderResponse,
  type ReminderUpdate,
} from '@/api/generated'
import { ChoiceChip, Choices } from '@/components/Choices'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Tone } from '@/components/Tone'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useRefreshReminders } from './cache'
import { daysRange } from './rules'
import { useReminderWords } from './useReminderWords'

/** What is offered for the time since the last one; any other number is typed in. */
const DAYS = [3, 7, 14, 30]

/** The longest every month has. */
const SHORTEST_MONTH = 28

const Question = ({ children }: { children: string }) => (
  <p aria-hidden="true" className="text-sm/5 font-semibold">
    {children}
  </p>
)

const Note = ({ children }: { children: string }) => (
  <p className="text-sm/5 text-muted-foreground">{children}</p>
)

/** When a kind of reminder comes: how often and from which date, or how long after the last
 * time it was done. */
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
  const since = reminder.trigger === 'since_last'
  const [own, setOwn] = useState(since && !DAYS.includes(reminder.days ?? 0))
  const { min, max } = daysRange(reminder)
  const daily = dated && repeat === 'daily'
  const count = /^\d+$/.test(days.trim()) ? Number(days) : NaN
  const right = dated ? daily || day >= today : count >= min && count <= max
  const changed =
    days !== start.days ||
    repeat !== start.repeat ||
    (!daily && day !== start.day)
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
      ? { repeat, starts_on: daily ? today : day }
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
              <div className="grid gap-2">
                <Question>{r('repeat')}</Question>
                <Choices
                  label={r('repeat')}
                  options={reminder.repeats.map((value) => ({
                    value,
                    label: r(value),
                  }))}
                  value={repeat}
                  onChange={setRepeat}
                  disabled={save.isPending}
                />
              </div>
              {daily ? (
                <Note>{r('then.daily')}</Note>
              ) : (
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
              )}
            </>
          ) : since ? (
            <>
              <div className="grid gap-2">
                <Question>{words.ask(reminder.kind)}</Question>
                <div
                  role="group"
                  aria-label={words.ask(reminder.kind)}
                  className="flex flex-wrap gap-2"
                >
                  {DAYS.map((value) => (
                    <ChoiceChip
                      key={value}
                      selected={!own && count === value}
                      onSelect={() => {
                        setOwn(false)
                        setDays(String(value))
                      }}
                      disabled={save.isPending}
                    >
                      {r('dayCount', { count: value })}
                    </ChoiceChip>
                  ))}
                  <ChoiceChip
                    selected={own}
                    onSelect={() => setOwn(true)}
                    disabled={save.isPending}
                  >
                    {r('own')}
                  </ChoiceChip>
                </div>
              </div>
              {own ? (
                <Field
                  inputMode="numeric"
                  autoComplete="off"
                  label={r('ownDays')}
                  value={days}
                  onChange={(event) => setDays(event.target.value)}
                  error={right ? undefined : r('daysError', { min, max })}
                />
              ) : null}
              <Note>{words.reset(reminder.kind)}</Note>
            </>
          ) : (
            <Field
              inputMode="numeric"
              autoComplete="off"
              label={r('daysBefore')}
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
