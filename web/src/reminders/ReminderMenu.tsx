import {
  BellMinus,
  BellOff,
  CalendarDays,
  Settings,
  SkipForward,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useListReminders, type OpenReminderResponse } from '@/api/generated'
import { RowButton } from '@/components/Block'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { useAdjust } from './useAdjust'
import { occurrence } from './dates'
import { canChange } from './rules'
import { useAnswers } from './useAnswers'
import { useReminderWords } from './useReminderWords'

/** What to do with a reminder instead of the thing itself: later, not this time, by other
 * settings, never. */
export function ReminderMenu({
  reminder,
  today,
  open,
  onClose,
}: {
  reminder: OpenReminderResponse
  /** The member's today. */
  today: string
  open: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: r } = useTranslation('reminders')
  const words = useReminderWords()
  const { answer, off } = useAnswers(reminder, today)
  const adjust = useAdjust()
  const settings = useListReminders()
  const setting = settings.data?.items.find(
    ({ kind }) => kind === reminder.kind,
  )
  const later = (days: number) => ({
    icon: CalendarDays,
    detail: r('back', { day: words.date(occurrence(today, 'daily', days)) }),
    onClick: () => answer.mutate({ answer: 'later', days }),
  })
  const rows = [
    { title: r('tomorrow'), ...later(1) },
    { title: r('inWeek'), ...later(7) },
    // Of a daily one it is the same as tomorrow.
    setting?.next_on && setting.repeat && setting.repeat !== 'daily'
      ? {
          icon: SkipForward,
          title: r('skip'),
          detail: r('skipText', { day: words.date(setting.next_on) }),
          onClick: () => answer.mutate({ answer: 'skip' }),
        }
      : null,
    reminder.trigger === 'records'
      ? {
          icon: BellMinus,
          title: r('mute'),
          onClick: () => answer.mutate({ answer: 'mute' }),
        }
      : null,
    setting && canChange(setting)
      ? {
          icon: Settings,
          title: r('change'),
          detail: [words.rhythm(setting), words.level(setting)]
            .filter(Boolean)
            .join(' · '),
          onClick: () => adjust(reminder.kind),
        }
      : null,
    {
      icon: BellOff,
      title: r('off'),
      detail: r('offText'),
      onClick: () => off.mutate(),
    },
  ].filter((row) => row !== null)
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent sheet aria-describedby={undefined}>
        <DialogTitle>{words.title(reminder)}</DialogTitle>
        <div className="divide-y divide-(--outline-variant)">
          {rows.map(({ onClick, ...row }) => (
            <RowButton
              key={row.title}
              {...row}
              end={null}
              onClick={() => {
                onClose()
                onClick()
              }}
            />
          ))}
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">{t('common.cancel')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
