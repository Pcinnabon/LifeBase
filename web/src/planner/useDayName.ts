import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/session'
import { addDays } from '@/workouts/calendarDates'
import { dayMonthText, todayIn } from '@/workouts/format'

/** A day in a sentence: "today", "tomorrow", "yesterday", "12 June". */
export function useDayName() {
  const { t, i18n } = useTranslation('planner')
  const { timezone } = useCurrentUser()
  const today = todayIn(timezone)
  return (day: string) =>
    day === today
      ? t('days.today')
      : day === addDays(today, 1)
        ? t('days.tomorrow')
        : day === addDays(today, -1)
          ? t('days.yesterday')
          : dayMonthText(day, i18n.language)
}
