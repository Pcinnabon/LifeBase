import { useMutation } from '@tanstack/react-query'
import { Bell, BellOff, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  answerReminder,
  takeBackReminderAnswer,
  updateReminder,
  type OpenReminderResponse,
  type ReminderAnswerPut,
} from '@/api/generated'
import { showToast } from '@/components/toastStore'
import { errorMessage } from '@/i18n/errors'
import { useRefreshReminders } from './cache'
import { occurrence } from './dates'
import { useReminderWords } from './useReminderWords'

/** What a member can say to an open reminder. Each says what will happen and can be
 * undone from the message, when the reminder has left the page already. */
export function useAnswers(
  { kind, ref, section }: OpenReminderResponse,
  today: string,
) {
  const { t } = useTranslation()
  const { t: r } = useTranslation('reminders')
  const { t: day } = useTranslation('today')
  const words = useReminderWords()
  const refresh = useRefreshReminders()

  const failed = (text: string, retry: () => void) =>
    showToast({
      text,
      section,
      failed: true,
      action: { label: t('common.retry'), onSelect: retry },
    })
  const done = (
    icon: LucideIcon,
    text: string,
    takeBack: () => Promise<unknown>,
  ) => {
    const undo = () =>
      void takeBack()
        .then(refresh)
        .catch((error: unknown) => failed(errorMessage(t, error), undo))
    showToast({
      icon,
      text,
      section,
      action: { label: day('undo'), onSelect: undo },
    })
    return refresh()
  }
  const until = (date: string | null) => {
    if (!date) return r('muted')
    return date === occurrence(today, 'daily', 1)
      ? r('untilTomorrow')
      : r('until', { day: words.date(date) })
  }

  const answer = useMutation({
    mutationFn: (data: ReminderAnswerPut) =>
      answerReminder(kind, { ...data, ref }),
    onSuccess: ({ hidden_until: date }) =>
      done(date ? Bell : BellOff, until(date), () =>
        takeBackReminderAnswer(kind, { ref }),
      ),
    onError: (_, data) => failed(r('laterFailed'), () => answer.mutate(data)),
  })
  const off = useMutation({
    mutationFn: () => updateReminder(kind, { enabled: false }),
    onSuccess: () =>
      done(BellOff, r('offDone'), () =>
        updateReminder(kind, { enabled: true }),
      ),
    onError: (error) => failed(errorMessage(t, error), () => off.mutate()),
  })
  return { answer, off }
}
