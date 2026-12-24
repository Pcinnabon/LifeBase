import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { CalendarEntry } from '@/api/generated'
import { Block } from '@/components/Block'
import { Button } from '@/components/ui/button'
import {
  dayNumber,
  isoWeekday,
  monthDays,
  monthOf,
  monthTitle,
  shiftMonth,
} from '../calendarDates'
import { dayMonthText, sentence, weekdayName, WEEKDAYS } from '../format'
import { LOOKS, lookOf } from './month'

/** The days of a month, each with what happened on it. */
export function MonthGrid({
  month,
  today,
  selected,
  byDay,
  onMonth,
  onSelect,
}: {
  month: string
  today: string
  selected: string
  byDay: ReadonlyMap<string, readonly CalendarEntry[]>
  onMonth: (month: string) => void
  onSelect: (day: string) => void
}) {
  const { t, i18n } = useTranslation('workouts')
  const { language } = i18n
  const days = monthDays(month).filter((day) => monthOf(day) === month)
  const name = sentence(monthTitle(month, language), language)
  const step = (by: 1 | -1) => (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t(by < 0 ? 'calendar.previous' : 'calendar.next')}
      onClick={() => onMonth(shiftMonth(month, by))}
    >
      {by < 0 ? <ChevronLeft /> : <ChevronRight />}
    </Button>
  )
  return (
    <Block>
      <div className="flex items-center justify-between gap-3">
        {step(-1)}
        <h2 aria-live="polite" className="font-bold">
          {name}
        </h2>
        {step(1)}
      </div>
      <div role="group" aria-label={name} className="month">
        {WEEKDAYS.map((day) => (
          <small key={day} aria-hidden="true">
            {weekdayName(day, language)}
          </small>
        ))}
        {days.map((day, index) => {
          const look = lookOf(byDay.get(day) ?? [])
          return (
            <button
              key={day}
              type="button"
              aria-pressed={day === selected}
              aria-current={day === today ? 'date' : undefined}
              aria-label={[
                dayMonthText(day, language),
                look && t(`calendar.look.${look}`),
              ]
                .filter(Boolean)
                .join(', ')}
              data-look={look ?? undefined}
              style={
                index === 0 ? { gridColumnStart: isoWeekday(day) } : undefined
              }
              onClick={() => onSelect(day)}
            >
              {dayNumber(day)}
            </button>
          )
        })}
      </div>
      <div className="month-legend">
        {LOOKS.map((look) => (
          <span key={look} data-look={look}>
            {t(`calendar.look.${look}`)}
          </span>
        ))}
      </div>
    </Block>
  )
}
