import { useMutation } from '@tanstack/react-query'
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

  const failed = (retry: () => void) => (error: unknown) =>
    showToast({
      text: errorMessage(t, error),
      failed: true,
      action: { label: t('common.retry'), onSelect: retry },
    })
  const done = (text: string, takeBack: () => Promise<unknown>) => {
    const undo = () => void takeBack().then(refresh).catch(failed(undo))
    showToast({ text, section, action: { label: day('undo'), onSelect: undo } })
    return refresh()
  }

  const answer = useMutation({
    mutationFn: (data: ReminderAnswerPut) =>
      answerReminder(kind, { ...data, ref }),
    onSuccess: ({ hidden_until: until }) =>
      done(until ? words.until(until, today) : r('muted'), () =>
        takeBackReminderAnswer(kind, { ref }),
      ),
    onError: (error, data) => failed(() => answer.mutate(data))(error),
  })
  const off = useMutation({
    mutationFn: () => updateReminder(kind, { enabled: false }),
    onSuccess: () =>
      done(r('offDone'), () => updateReminder(kind, { enabled: true })),
    onError: (error) => failed(() => off.mutate())(error),
  })
  return { answer, off }
}
