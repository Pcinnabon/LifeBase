import type { TFunction } from 'i18next'
import type { StockItemResponse } from '@/api/generated'
import { daysSince } from '@/reminders/dates'
import { agoText } from '@/workouts/format'
import { amountText } from './amounts'

type Words = TFunction<'storage'>

/** Longer than so many days ago, a date says more. */
const LONG_AGO = 60
const MONTH = 30.4

/** "Once a week", "every 45 days", "every 6 months". */
export function oftenText(days: number, t: Words): string {
  if (days <= 1) return t('check.every.day')
  if (days >= 6 && days <= 8) return t('check.every.week')
  if (days >= 13 && days <= 15) return t('check.every.weeks')
  if (days >= 27 && days <= 34) return t('check.every.month')
  // From two months on nobody counts days.
  return days < 55
    ? t('check.every.days', { count: days })
    : t('check.every.months', { count: Math.round(days / MONTH) })
}

/** How it is usually bought, or null while that is not known. */
export function habitText(
  { habit, unit }: Pick<StockItemResponse, 'habit' | 'unit'>,
  today: string,
  t: Words,
  language: string,
): string | null {
  if (!habit) return null
  const past = daysSince(habit.last_on, today)
  const ago =
    past >= 0 && past <= LONG_AGO
      ? new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(
          past ? -past : 0,
          'day',
        )
      : agoText(habit.last_on, today, language)
  const often = oftenText(habit.days, t)
  return unit && habit.amount
    ? t('check.usual', {
        amount: amountText(habit.amount, unit, t, language),
        often,
        ago,
      })
    : t('check.often', { often, ago })
}
