import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListReminders, type OpenReminderResponse } from '@/api/generated'
import { Tone } from '@/components/Tone'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { ReminderSheet } from './ReminderSheet'
import { canChange } from './rules'
import { useAnswers } from './useAnswers'
import { useReminderWords } from './useReminderWords'

const LATER = [1, 3, 7] as const

/** What to do with a reminder instead of the thing itself: later, not this time, another
 * time, never. */
export function AnswerSheet({
  reminder,
  today,
  onClose,
}: {
  reminder: OpenReminderResponse
  today: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: r } = useTranslation('reminders')
  const words = useReminderWords()
  const { answer, off } = useAnswers(reminder, today, onClose)
  const settings = useListReminders()
  const [changing, setChanging] = useState(false)
  const setting = settings.data?.items.find(
    ({ kind }) => kind === reminder.kind,
  )
  const record = reminder.trigger === 'records'
  const busy = answer.isPending || off.isPending
  const error = answer.error ?? off.error
  if (changing && setting) {
    return <ReminderSheet reminder={setting} today={today} onClose={onClose} />
  }
  return (
    <Tone section={reminder.section}>
      <Dialog open onOpenChange={onClose}>
        <DialogContent sheet showCloseButton>
          <DialogTitle>{words.title(reminder)}</DialogTitle>
          <DialogDescription>{words.detail(reminder, today)}</DialogDescription>
          <div role="group" aria-label={r('ask')} className="grid gap-2">
            <p aria-hidden="true" className="text-sm/5 font-semibold">
              {r('ask')}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {LATER.map((days) => (
                <Button
                  key={days}
                  variant="secondary"
                  size="sm"
                  className="h-auto min-h-11 px-1 py-2 whitespace-normal"
                  disabled={busy}
                  onClick={() => answer.mutate({ answer: 'later', days })}
                >
                  {r(`in${days}`)}
                </Button>
              ))}
            </div>
          </div>
          {error ? (
            <p role="alert" className="text-sm/5 text-destructive">
              {errorMessage(t, error)}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                answer.mutate({ answer: record ? 'mute' : 'skip' })
              }
            >
              {r(record ? 'mute' : 'skip')}
            </Button>
            {setting && canChange(setting) ? (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => setChanging(true)}
              >
                {r('change')}
              </Button>
            ) : null}
            <Button
              variant="destructive"
              disabled={busy}
              pending={off.isPending}
              onClick={() => off.mutate()}
            >
              {r('off')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Tone>
  )
}
