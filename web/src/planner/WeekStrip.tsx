import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useGetPlanCalendar, type PlanDayResponse } from '@/api/generated'
import { Block } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { addDays, dayNumber, isoWeekday } from '@/workouts/calendarDates'
import {
  dayMonthText,
  fullDayText,
  sentence,
  weekdayName,
} from '@/workouts/format'
import { dayAddress } from './addresses'

/** The day, how much of it is done, and the week around it. */
export function WeekStrip({ plan }: { plan: PlanDayResponse }) {
  const { t, i18n } = useTranslation('planner')
  const { language } = i18n
  const { day, today, done, total } = plan
  const first = addDays(day, 1 - isoWeekday(day))
  const week = Array.from({ length: 7 }, (_, index) => addDays(first, index))
  const { data } = useGetPlanCalendar({ from: first, to: week[6] })
  const busy = new Set(
    data?.days
      .filter(({ items, ahead }) => items.length + ahead.length > 0)
      .map(({ day: one }) => one),
  )
  const to = (target: string) =>
    dayAddress(target === today ? undefined : target)
  return (
    <Block>
      <div className="flex items-center gap-1">
        <h2 className="min-w-0 flex-1 font-bold">
          {sentence(fullDayText(day, language), language)}
        </h2>
        <Button asChild variant="ghost" size="icon">
          <Link to={to(addDays(day, -7))} aria-label={t('week.previous')}>
            <ChevronLeft />
          </Link>
        </Button>
        <Button asChild variant="ghost" size="icon">
          <Link to={to(addDays(day, 7))} aria-label={t('week.next')}>
            <ChevronRight />
          </Link>
        </Button>
      </div>
      <nav aria-label={t('week.label')} className="plan-week">
        {week.map((one) => (
          <Link
            key={one}
            to={to(one)}
            aria-label={dayMonthText(one, language)}
            aria-current={
              one === day ? 'page' : one === today ? 'date' : undefined
            }
            data-busy={busy.has(one) ? '' : undefined}
          >
            <small>{weekdayName(isoWeekday(one), language)}</small>
            {dayNumber(one)}
            <i aria-hidden="true" />
          </Link>
        ))}
      </nav>
      {total > 0 ? (
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">
            {t('day.progress', { done, total })}
          </p>
          <div
            role="progressbar"
            aria-label={t('day.progressLabel')}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
            className="h-1.5 overflow-hidden rounded-full bg-surface-variant"
          >
            <div
              className="h-full bg-tone transition-[width] duration-(--duration-base)"
              style={{ width: `${(done / total) * 100}%` }}
            />
          </div>
        </div>
      ) : null}
      {day !== today ? (
        <Button asChild variant="secondary">
          <Link to={dayAddress()}>{t('day.toToday')}</Link>
        </Button>
      ) : null}
    </Block>
  )
}
