import { keepPreviousData } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import {
  useGetPlanCalendar,
  type PlanCalendar,
  type PlanItemResponse,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useOnline } from '@/pwa/online'
import {
  addDays,
  dayNumber,
  isoWeekday,
  monthDays,
  monthOf,
  monthTitle,
  shiftMonth,
} from '@/workouts/calendarDates'
import {
  dayMonthText,
  fullDayText,
  sentence,
  todayIn,
  weekdayName,
  WEEKDAYS,
} from '@/workouts/format'
import { CALENDAR, dayAddress } from './addresses'
import { minutesOf } from './clock'
import { ItemCard } from './ItemCard'
import { ItemSheet } from './ItemSheet'
import { lanesOf } from './lanes'
import { PlanPage } from './PlanPage'
import { useItemActions } from './useItemActions'

type View = 'month' | 'week'
const DAY = /^\d{4}-\d{2}-\d{2}$/

const address = (day: string, view: View) =>
  `${CALENDAR}?day=${day}&view=${view}`

/** The plan of a month with the chosen day under it, or a week by the hour (a computer;
 * a phone lists the days of the week). The day and the view are in the address. */
export function CalendarPage() {
  const { t, i18n } = useTranslation('planner')
  const { language } = i18n
  const { timezone } = useCurrentUser()
  const wide = useMediaQuery('(width >= 60rem)')
  const [query, setQuery] = useSearchParams()
  const asked = query.get('day')
  const day = asked && DAY.test(asked) ? asked : todayIn(timezone)
  const view: View = query.get('view') === 'week' ? 'week' : 'month'
  const month = monthOf(day)
  const monday = addDays(day, 1 - isoWeekday(day))
  const shown =
    view === 'month'
      ? monthDays(month)
      : Array.from({ length: 7 }, (_, index) => addDays(monday, index))
  const [first] = shown
  const last = shown[shown.length - 1]
  const calendar = useGetPlanCalendar(
    { from: first, to: last },
    { query: { placeholderData: keepPreviousData } },
  )
  const [open, setOpen] = useState<string | null>(null)
  const item = calendar.data?.days
    .flatMap(({ items }) => items)
    .find(({ id }) => id === open)
  const step = (by: 1 | -1) =>
    view === 'week' ? addDays(day, by * 7) : `${shiftMonth(month, by)}-01`
  const title =
    view === 'month'
      ? sentence(monthTitle(month, language), language)
      : `${dayMonthText(first, language)} – ${dayMonthText(last, language)}`
  return (
    <PlanPage tab="calendar" wide day={day}>
      <Block>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex min-w-60 flex-1 items-center gap-1">
            <Button asChild variant="ghost" size="icon">
              <Link
                to={address(step(-1), view)}
                aria-label={t(`calendar.previous.${view}`)}
              >
                <ChevronLeft />
              </Link>
            </Button>
            <h2 aria-live="polite" className="flex-1 text-center font-bold">
              {title}
            </h2>
            <Button asChild variant="ghost" size="icon">
              <Link
                to={address(step(1), view)}
                aria-label={t(`calendar.next.${view}`)}
              >
                <ChevronRight />
              </Link>
            </Button>
          </div>
          <Choices
            className="min-w-52 max-md:flex-1"
            label={t('calendar.view')}
            value={view}
            onChange={(next) =>
              setQuery({ day, view: next }, { replace: true })
            }
            options={[
              { value: 'month', label: t('calendar.month') },
              { value: 'week', label: t('calendar.week') },
            ]}
          />
        </div>
        {calendar.data ? (
          view === 'month' ? (
            <Month
              data={calendar.data}
              days={shown}
              month={month}
              chosen={day}
            />
          ) : wide ? (
            <Week data={calendar.data} days={shown} onOpen={setOpen} />
          ) : null
        ) : calendar.isError ? (
          <LoadFailed
            error={calendar.error}
            onRetry={() => void calendar.refetch()}
          />
        ) : (
          <PageLoading shape="month" />
        )}
      </Block>
      {calendar.data
        ? (view === 'month' ? [day] : wide ? [] : shown).map((one) => (
            <DayList
              key={one}
              day={one}
              today={calendar.data.today}
              items={
                calendar.data.days.find((entry) => entry.day === one)?.items ??
                []
              }
              onOpen={setOpen}
            />
          ))
        : null}
      {item ? <ItemSheet item={item} onClose={() => setOpen(null)} /> : null}
    </PlanPage>
  )
}

const DOTS = 4

function Month({
  data,
  days,
  month,
  chosen,
}: {
  data: PlanCalendar
  days: string[]
  month: string
  chosen: string
}) {
  const { t, i18n } = useTranslation('planner')
  const { language } = i18n
  const byDay = new Map(data.days.map(({ day, items }) => [day, items]))
  return (
    <div className="plan-month">
      {WEEKDAYS.map((weekday) => (
        <small key={weekday} aria-hidden="true">
          {weekdayName(weekday, language)}
        </small>
      ))}
      {days.map((day) => {
        const items = byDay.get(day) ?? []
        return (
          <Link
            key={day}
            to={address(day, 'month')}
            replace
            aria-current={day === data.today ? 'date' : undefined}
            data-chosen={day === chosen ? '' : undefined}
            data-outside={monthOf(day) === month ? undefined : ''}
            aria-label={`${dayMonthText(day, language)}, ${t('calendar.items', { count: items.length })}`}
          >
            {dayNumber(day)}
            <span className="plan-dots" aria-hidden="true">
              {items.slice(0, DOTS).map((item) => (
                <i key={item.id} data-source={item.source_section} />
              ))}
            </span>
          </Link>
        )
      })}
    </div>
  )
}

/** The height of an hour in the week, in pixels. */
const HOUR = 44
/** The least height of an item, a line of text, and the air under it. */
const LINE = 20
const AIR = 2

/** A week by the hour. What has no hour stands under the name of its day. */
function Week({
  data,
  days,
  onOpen,
}: {
  data: PlanCalendar
  days: string[]
  onOpen: (id: string) => void
}) {
  const { t, i18n } = useTranslation('planner')
  const { language } = i18n
  const { hours, today } = data
  const timed = data.days.flatMap(({ items }) =>
    items.flatMap(({ start, duration_min }) =>
      start ? [[minutesOf(start), minutesOf(start) + duration_min]] : [],
    ),
  )
  const opens = Math.floor(
    Math.min(minutesOf(hours.day_start), ...timed.map(([at]) => at)) / 60,
  )
  const closes = Math.min(
    24,
    Math.ceil(
      Math.max(minutesOf(hours.day_end), ...timed.map(([, end]) => end)) / 60,
    ),
  )
  const height = (closes - opens) * HOUR
  const place = (from: number, to: number) => {
    const top = Math.max(0, ((from - opens * 60) / 60) * HOUR)
    const bottom = Math.min(height, ((to - opens * 60) / 60) * HOUR)
    return { top, height: Math.max(LINE, bottom - top - AIR) }
  }
  /** What has an hour on a day, each in its column when several stand at one time. */
  const placed = (items: PlanItemResponse[]) => {
    const spans = items.flatMap((item) => {
      if (!item.start) return []
      const from = minutesOf(item.start)
      return [{ item, from, style: place(from, from + item.duration_min) }]
    })
    const lanes = lanesOf(
      spans.map(({ from, style }) => [
        from,
        from + ((style.height + AIR) / HOUR) * 60,
      ]),
    )
    return spans.map(({ item, style }, index) => {
      const { lane, of } = lanes[index]
      return {
        item,
        style: {
          ...style,
          left: `${(lane / of) * 100}%`,
          width: `${100 / of}%`,
        },
      }
    })
  }
  const byDay = new Map(data.days.map(({ day, items }) => [day, items]))
  const chip = (
    item: PlanItemResponse,
    style?: { top: number; height: number },
  ) => (
    <button
      key={item.id}
      type="button"
      aria-haspopup="dialog"
      className="plan-chip"
      data-source={item.source_section}
      data-over={item.status === 'planned' ? undefined : ''}
      style={style}
      title={item.title}
      onClick={() => onOpen(item.id)}
    >
      {item.start ? <span className="sr-only">{item.start} </span> : null}
      {style ? (
        // Whole lines only: as many as the height holds.
        <span
          className="line-clamp-(--lines)"
          style={{
            '--lines': Math.max(1, Math.floor((style.height - 6) / 16)),
          }}
        >
          {item.title}
        </span>
      ) : (
        item.title
      )}
    </button>
  )
  return (
    <div className="plan-grid" style={{ '--hour': `${HOUR}px` }}>
      <span />
      {days.map((day) => (
        <header key={day}>
          <Link
            to={dayAddress(day === today ? undefined : day)}
            aria-label={fullDayText(day, language)}
            aria-current={day === today ? 'date' : undefined}
          >
            {weekdayName(isoWeekday(day), language)} {dayNumber(day)}
          </Link>
          {(byDay.get(day) ?? [])
            .filter(({ start }) => start === null)
            .map((item) => chip(item))}
        </header>
      ))}
      <div className="plan-hours" aria-hidden="true">
        {Array.from({ length: closes - opens }, (_, index) => (
          <span key={index}>{`${opens + index}:00`}</span>
        ))}
      </div>
      {days.map((day) => (
        <div
          key={day}
          role="group"
          aria-label={t('calendar.hoursOf', {
            day: dayMonthText(day, language),
          })}
          className="plan-lane"
          style={{ height }}
        >
          {hours.work_days.includes(isoWeekday(day)) ? (
            <span
              aria-hidden="true"
              style={place(
                minutesOf(hours.work_start),
                minutesOf(hours.work_end),
              )}
            />
          ) : null}
          {placed(byDay.get(day) ?? []).map(({ item, style }) =>
            chip(item, style),
          )}
        </div>
      ))}
    </div>
  )
}

function DayList({
  day,
  today,
  items,
  onOpen,
}: {
  day: string
  today: string
  items: PlanItemResponse[]
  onOpen: (id: string) => void
}) {
  const { t, i18n } = useTranslation('planner')
  const online = useOnline()
  const actions = useItemActions()
  return (
    <Block>
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-bold">
          {sentence(fullDayText(day, i18n.language), i18n.language)}
        </h3>
        <Button asChild variant="link" className="h-auto min-h-8 p-0">
          <Link to={dayAddress(day === today ? undefined : day)}>
            {t('calendar.openDay')}
          </Link>
        </Button>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('timeline.empty')}</p>
      ) : (
        <ol className="plan-line">
          {items.map((item) => (
            <li key={item.id}>
              <time>{item.start ?? ''}</time>
              <ItemCard
                item={item}
                busy={actions.pending}
                onOpen={() => onOpen(item.id)}
                onToggle={
                  online
                    ? () =>
                        item.status === 'planned'
                          ? actions.finish(item)
                          : actions.reopen(item)
                    : undefined
                }
              />
            </li>
          ))}
        </ol>
      )}
      {actions.dialog}
    </Block>
  )
}
