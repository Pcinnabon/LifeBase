import {
  BellMinus,
  BellOff,
  CalendarClock,
  Settings2,
  SkipForward,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useListReminders, type OpenReminderResponse } from '@/api/generated'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ReminderSheet } from './ReminderSheet'
import { canChange } from './rules'
import { useAnswers } from './useAnswers'

/** What to do with a reminder instead of the thing itself: later, not this time, at
 * another time, never. `trigger` is the button that opens it. */
export function ReminderMenu({
  reminder,
  today,
  trigger,
}: {
  reminder: OpenReminderResponse
  /** The member's today. */
  today: string
  trigger: ReactNode
}) {
  const { t } = useTranslation('reminders')
  const { answer, off } = useAnswers(reminder, today)
  const [changing, setChanging] = useState(false)
  const settings = useListReminders()
  const setting = settings.data?.items.find(
    ({ kind }) => kind === reminder.kind,
  )
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          asChild
          disabled={answer.isPending || off.isPending}
        >
          {trigger}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onSelect={() => answer.mutate({ answer: 'later', days: 1 })}
          >
            <CalendarClock />
            {t('tomorrow')}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => answer.mutate({ answer: 'later', days: 7 })}
          >
            <CalendarClock />
            {t('inWeek')}
          </DropdownMenuItem>
          {/* Of a daily one it is the same as tomorrow. */}
          {setting?.trigger === 'repeating' && setting.repeat !== 'daily' ? (
            <DropdownMenuItem
              onSelect={() => answer.mutate({ answer: 'skip' })}
            >
              <SkipForward />
              {t('skip')}
            </DropdownMenuItem>
          ) : null}
          {reminder.trigger === 'records' ? (
            <DropdownMenuItem
              onSelect={() => answer.mutate({ answer: 'mute' })}
            >
              <BellMinus />
              {t('mute')}
            </DropdownMenuItem>
          ) : null}
          {setting && canChange(setting) ? (
            <DropdownMenuItem onSelect={() => setChanging(true)}>
              <Settings2 />
              {t('change')}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => off.mutate()}>
            <BellOff />
            {t('off')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {changing && setting ? (
        <ReminderSheet
          reminder={setting}
          today={today}
          onClose={() => setChanging(false)}
        />
      ) : null}
    </>
  )
}
