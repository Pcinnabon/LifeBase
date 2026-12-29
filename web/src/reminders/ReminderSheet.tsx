import { RotateCcw } from 'lucide-react'
import {
  useEffect,
  useEffectEvent,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useBlocker } from 'react-router'
import {
  useResetReminder,
  useUpdateReminder,
  type ReminderImportance,
  type ReminderRepeat,
  type ReminderResponse,
  type ReminderUpdate,
} from '@/api/generated'
import { ChoiceChip, Choices, type Choice } from '@/components/Choices'
import { Field } from '@/components/Field'
import { Tone } from '@/components/Tone'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useStoreReminder } from './cache'
import { occurrence, upcoming } from './dates'
import { daysRange } from './rules'
import { useReminderWords } from './useReminderWords'

/** What is offered for the time since the last one; any other number is typed in. */
const DAYS = [3, 7, 14, 30]
const IMPORTANCE = ['low', 'normal', 'high'] as const

const Note = ({ children }: { children: string }) => (
  <p className="text-sm/5 text-muted-foreground">{children}</p>
)

/** One question with its options and what follows from the answer. */
function Question({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="grid gap-2.5">
      <p aria-hidden="true" className="font-semibold">
        {title}
      </p>
      {children}
      {hint ? <Note>{hint}</Note> : null}
    </div>
  )
}

/** A question with a few options side by side. */
function Options<Value extends string>({
  hint,
  ...choices
}: ComponentProps<typeof Choices<Value>> & {
  options: Choice<Value>[]
  hint?: string
}) {
  return (
    <Question title={choices.label} hint={hint}>
      <Choices {...choices} />
    </Question>
  )
}

/** A number of days, saved with Enter or on the way out of the field. */
function DaysField({
  label,
  value,
  range: { min, max },
  onSave,
}: {
  label: string
  value: number
  range: { min: number; max: number }
  onSave: (days: number, onError: () => void) => void
}) {
  const { t } = useTranslation('reminders')
  const [text, setText] = useState(String(value))
  const [wrong, setWrong] = useState(false)
  // What was saved, or came back after a failure, takes the place of what was typed.
  const [shown, setShown] = useState(value)
  if (shown !== value) {
    setShown(value)
    setText(String(value))
  }
  const save = () => {
    const days = /^\d+$/.test(text.trim()) ? Number(text) : NaN
    const right = days >= min && days <= max
    setWrong(!right)
    if (right && days !== value) onSave(days, () => setText(String(value)))
  }
  return (
    <Field
      inputMode="numeric"
      autoComplete="off"
      label={label}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === 'Enter') save()
      }}
      error={wrong ? t('daysError', { min, max }) : undefined}
    />
  )
}

/** The first date of a reminder that does not come every day, and the two after it. */
function FirstDate({
  repeat,
  start,
  today,
  onSave,
}: {
  repeat: ReminderRepeat
  /** The date the row is counted from. */
  start: string
  today: string
  onSave: (day: string, onError: () => void) => void
}) {
  const { t } = useTranslation('reminders')
  const words = useReminderWords()
  const [saved, ...next] = upcoming(start, repeat, today, 3)
  const [day, setDay] = useState(saved)
  // What was saved, or came back after a failure, takes the place of what was typed.
  const [shown, setShown] = useState(saved)
  if (shown !== saved) {
    setShown(saved)
    setDay(saved)
  }
  const [first, second] = next.map(words.date)
  const weekday = new Date(`${saved}T00:00:00Z`).getUTCDay()
  return (
    <Field
      type="date"
      label={t('startsOn')}
      value={day}
      min={today}
      required
      onChange={(event) => {
        const { value } = event.target
        setDay(value)
        if (value >= today && value !== saved) {
          onSave(value, () => setDay(saved))
        }
      }}
      hint={
        repeat === 'daily'
          ? undefined
          : t(`then.${repeat}`, {
              // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a day of the week is 0 to 6
              weekday: t(`weekdays.${weekday as 0}`),
              first,
              second,
            })
      }
      error={day >= today ? undefined : t('dateError')}
    />
  )
}

/** Back closes the sheet, not the page under it. */
function useBackCloses(onClose: () => void) {
  const blocker = useBlocker(true)
  const wentBack = blocker.state === 'blocked'
  const onBack = useEffectEvent(() => {
    blocker.reset?.()
    onClose()
  })
  useEffect(() => {
    if (wentBack) onBack()
  }, [wentBack])
}

/** When a kind of reminder comes and how important it is. Every change is saved at once;
 * what the server did not take goes back. */
export function ReminderSheet({
  reminder: stored,
  today,
  onClose,
}: {
  reminder: ReminderResponse
  today: string
  onClose: () => void
}) {
  const { t: r } = useTranslation('reminders')
  const words = useReminderWords()
  const store = useStoreReminder()
  useBackCloses(onClose)
  const { kind, trigger, repeats } = stored
  // One after another, so that the last choice is the one that stays.
  const mutation = { onSuccess: store, scope: { id: `reminder ${kind}` } }
  const update = useUpdateReminder({ mutation })
  const reset = useResetReminder({ mutation })
  const saving = update.isPending || reset.isPending
  const save = (data: ReminderUpdate, onError?: () => void) => {
    reset.reset()
    update.mutate({ kind, data }, { onError })
  }
  // The choice shows at once.
  const reminder = {
    ...stored,
    ...(update.isPending ? update.variables.data : {}),
  }
  const { days, repeat, importance } = reminder
  const start = reminder.starts_on ?? today
  const since = trigger === 'since_last'
  const [own, setOwn] = useState(since && !DAYS.includes(stored.days ?? 0))
  const choose = (next: ReminderRepeat) => {
    if (next === repeat) return
    if (next === 'daily') {
      save({ repeat: next })
      return
    }
    save({
      repeat: next,
      starts_on:
        repeat && repeat !== 'daily'
          ? upcoming(start, repeat, today, 1)[0]
          : occurrence(today, next, 1),
    })
  }
  return (
    <Tone section={reminder.section}>
      <Dialog open onOpenChange={onClose}>
        <DialogContent sheet showCloseButton aria-describedby={undefined}>
          <DialogTitle>{words.name(kind)}</DialogTitle>
          {!saving && (update.isError || reset.isError) ? (
            <p role="alert" className="text-sm/5 text-destructive">
              {r('notSaved')}
            </p>
          ) : null}
          {repeat ? (
            <Options
              label={r('repeat')}
              options={repeats.map((value) => ({ value, label: r(value) }))}
              value={repeat}
              onChange={choose}
              disabled={saving}
              hint={repeat === 'daily' ? words.daily(kind) : undefined}
            />
          ) : null}
          {repeat && repeat !== 'daily' ? (
            <FirstDate
              repeat={repeat}
              start={start}
              today={today}
              onSave={(day, onError) =>
                save({ repeat, starts_on: day }, onError)
              }
            />
          ) : null}
          {trigger === 'waiting' ? <Note>{words.about(kind)}</Note> : null}
          {since ? (
            <Question title={words.ask(kind)} hint={words.again(kind)}>
              <div
                role="group"
                aria-label={words.ask(kind)}
                className="flex flex-wrap gap-2"
              >
                {DAYS.map((value) => (
                  <ChoiceChip
                    key={value}
                    selected={!own && days === value}
                    onSelect={() => {
                      setOwn(false)
                      if (days !== value) save({ days: value })
                    }}
                    disabled={saving}
                  >
                    {r('dayCount', { count: value })}
                  </ChoiceChip>
                ))}
                <ChoiceChip
                  selected={own}
                  onSelect={() => setOwn(true)}
                  disabled={saving}
                >
                  {r('own')}
                </ChoiceChip>
              </div>
            </Question>
          ) : null}
          {(since ? own : trigger === 'records') && days !== null ? (
            <DaysField
              label={r(since ? 'ownDays' : 'daysBefore')}
              value={days}
              range={daysRange(stored)}
              onSave={(value, onError) => save({ days: value }, onError)}
            />
          ) : null}
          {importance ? (
            <Options<ReminderImportance>
              label={r('importance.title')}
              options={IMPORTANCE.map((value) => ({
                value,
                label: r(`importance.${value}`),
              }))}
              value={importance}
              onChange={(value) => {
                if (value !== importance) save({ importance: value })
              }}
              disabled={saving}
              hint={r('importance.text')}
            />
          ) : null}
          {stored.changed ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                update.reset()
                reset.mutate(
                  { kind },
                  {
                    onSuccess: (saved) =>
                      setOwn(since && !DAYS.includes(saved.days ?? 0)),
                  },
                )
              }}
              className="flex min-h-15 w-full items-center gap-4 border-t border-(--outline-variant) pt-2.5 text-left font-medium outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-focus"
            >
              <RotateCcw aria-hidden="true" className="size-6 shrink-0" />
              <span className="min-w-0 flex-1 break-words">
                {r('reset')}
                <small className="mt-0.75 block text-sm/5 font-normal text-muted-foreground">
                  {words.defaults(stored)}
                </small>
              </span>
            </button>
          ) : null}
        </DialogContent>
      </Dialog>
    </Tone>
  )
}
