import { useTranslation } from 'react-i18next'
import { addDays } from '@/workouts/calendarDates'
import { dayText, sentence } from '@/workouts/format'

export const MENU_DAYS = 7

/** The week of the menu, from today. */
export const menuDays = (today: string): string[] =>
  Array.from({ length: MENU_DAYS }, (_, index) => addDays(today, index))

/** "Today", "Tomorrow", then a weekday with its date. */
export function useDayName(today: string) {
  const { t, i18n } = useTranslation('storage')
  return (day: string): string => {
    if (day === today) return t('menu.today')
    if (day === addDays(today, 1)) return t('menu.tomorrow')
    return sentence(dayText(day, i18n.language), i18n.language)
  }
}
