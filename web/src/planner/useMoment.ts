import { useTranslation } from 'react-i18next'
import { clockText, minutesOf } from './clock'
import type { Pick } from './pickNow'

/** Why this item leads: "Now, until 14:30", "In 10 minutes", "Important today". */
export function useMoment() {
  const { t } = useTranslation('planner')
  return ({ item, moment }: Pick, now: number): string => {
    const start = minutesOf(item.start ?? '00:00')
    switch (moment) {
      case 'now':
        return item.kind === 'reminder'
          ? t('home.now')
          : t('home.nowUntil', { time: clockText(start + item.duration_min) })
      case 'soon':
        return t('home.soon', { count: start - now })
      case 'next':
        return t('home.next', { time: clockText(start) })
      default:
        return t(`home.${moment}`)
    }
  }
}
