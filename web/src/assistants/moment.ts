import { useTranslation } from 'react-i18next'
import { formatLongDate } from '@/auth/session'

const DAY = 24 * 60 * 60_000

/** "June 9", and with the year when it is another one. */
export function useDay() {
  const { i18n } = useTranslation()
  return (value: string) => {
    const at = new Date(value)
    const isThisYear = at.getFullYear() === new Date().getFullYear()
    return isThisYear
      ? new Intl.DateTimeFormat(i18n.language, {
          day: 'numeric',
          month: 'long',
        }).format(at)
      : formatLongDate(i18n.language, value)
  }
}

/** "Today, 2:05 PM", "Yesterday, 8:40 PM", "June 9, 11:20 AM". */
export function useMoment() {
  const { i18n } = useTranslation()
  const language = i18n.language
  return (value: string) => {
    const at = new Date(value)
    const time = { hour: 'numeric', minute: '2-digit' } as const
    const midnight = new Date().setHours(0, 0, 0, 0)
    // Rounded: a day of the clock change is an hour shorter or longer.
    const days = Math.round(
      (new Date(at).setHours(0, 0, 0, 0) - midnight) / DAY,
    )
    if (days !== 0 && days !== -1) {
      return new Intl.DateTimeFormat(language, {
        day: 'numeric',
        month: 'long',
        ...time,
      }).format(at)
    }
    const word = new Intl.RelativeTimeFormat(language, {
      numeric: 'auto',
    }).format(days, 'day')
    const clock = new Intl.DateTimeFormat(language, time).format(at)
    return `${word.charAt(0).toLocaleUpperCase(language)}${word.slice(1)}, ${clock}`
  }
}
