import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  useGetWorkoutCalendar,
  useListPrograms,
  type CalendarEntry,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import {
  dayNumber,
  isMonth,
  monthDays,
  monthOf,
  monthTitle,
  shiftMonth,
  weeksOf,
} from './calendarDates'
import { LEGEND, STATUS_DOT } from './calendarStatus'
import { DayDetails } from './DayDetails'
import { WEEKDAYS, dayText, weekdayName } from './format'
import { PeriodDialog } from './PeriodDialog'
import { todayIn } from './programChoice'

type View = 'month' | 'list'

/** Wide screens start with the month grid, phones with the list of weeks. */
function defaultView(): View {
  return (globalThis.matchMedia?.('(min-width: 768px)').matches ?? true)
    ? 'month'
    : 'list'
}

const ALL_PROGRAMS = { limit: 100 } as const

/** The workout calendar: every program's days with their status, a month at a time. */
export function CalendarPage() {
  const { t, i18n } = useTranslation()
  const user = useCurrentUser()
  const [params, setParams] = useSearchParams()
  const localToday = todayIn(user.timezone)
  const asked = params.get('month')
  const month = isMonth(asked) ? asked : monthOf(localToday)
  const days = monthDays(month)
  const calendar = useGetWorkoutCalendar({
    from: days[0],
    to: days[days.length - 1],
  })
  const programs = useListPrograms(ALL_PROGRAMS)
  const [view, setView] = useState<View>(defaultView)
  const [chosen, setChosen] = useState<string | null>(null)
  const [period, setPeriod] = useState(false)

  const today = calendar.data?.today ?? localToday
  const selected =
    chosen !== null && days.includes(chosen)
      ? chosen
      : days.includes(today)
        ? today
        : null
  const byDay = new Map<string, CalendarEntry[]>()
  for (const entry of calendar.data?.entries ?? []) {
    byDay.set(entry.day, [...(byDay.get(entry.day) ?? []), entry])
  }
  const names = new Map(
    (programs.data?.items ?? []).map((program) => [program.id, program.name]),
  )
  const active = (programs.data?.items ?? []).filter(
    (program) => program.status === 'active',
  )
  const goTo = (delta: number) => {
    setChosen(null)
    setParams({ month: shiftMonth(month, delta) })
  }
  const details = (day: string) => (
    <DayDetails
      day={day}
      today={today}
      entries={byDay.get(day) ?? []}
      names={names}
    />
  )

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Button asChild variant="link" className="h-auto px-0">
          <Link to="/workouts">← {t('sections.workouts.title')}</Link>
        </Button>
        <h1 className="text-2xl font-semibold">
          {t('workouts.calendar.title')}
        </h1>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('workouts.calendar.previous')}
            onClick={() => goTo(-1)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <h2 className="min-w-40 text-center text-lg font-medium first-letter:uppercase">
            {monthTitle(month, i18n.language)}
          </h2>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('workouts.calendar.next')}
            onClick={() => goTo(1)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <div
            role="group"
            aria-label={t('workouts.calendar.view')}
            className="flex gap-1"
          >
            {(['month', 'list'] as const).map((item) => (
              <Button
                key={item}
                size="sm"
                variant={view === item ? 'secondary' : 'ghost'}
                aria-pressed={view === item}
                onClick={() => setView(item)}
              >
                {t(`workouts.calendar.${item}`)}
              </Button>
            ))}
          </div>
          {active.length > 0 ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setPeriod(true)}
            >
              {t('workouts.calendar.markPeriod')}
            </Button>
          ) : null}
        </div>
      </div>

      {calendar.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(t, calendar.error)}
        </p>
      ) : null}

      {view === 'month' ? (
        <div className="space-y-4">
          <div
            role="grid"
            aria-label={monthTitle(month, i18n.language)}
            className="grid grid-cols-7 gap-1"
          >
            {WEEKDAYS.map((weekday) => (
              <div
                key={weekday}
                role="columnheader"
                className="pb-1 text-center text-xs text-muted-foreground"
              >
                {weekdayName(weekday, i18n.language)}
              </div>
            ))}
            {days.map((day) => (
              <DayCell
                key={day}
                day={day}
                entries={byDay.get(day) ?? []}
                outside={monthOf(day) !== month}
                today={day === today}
                selected={day === selected}
                onSelect={() => setChosen(day)}
              />
            ))}
          </div>
          <Legend />
          {selected ? details(selected) : null}
        </div>
      ) : (
        <WeekList
          days={days}
          month={month}
          byDay={byDay}
          names={names}
          selected={selected}
          onSelect={setChosen}
          details={details}
        />
      )}

      <PeriodDialog
        open={period}
        onOpenChange={setPeriod}
        today={today}
        programs={active}
      />
    </div>
  )
}

function DayCell({
  day,
  entries,
  outside,
  today,
  selected,
  onSelect,
}: {
  day: string
  entries: CalendarEntry[]
  outside: boolean
  today: boolean
  selected: boolean
  onSelect: () => void
}) {
  const { t, i18n } = useTranslation()
  const statuses = entries
    .map((entry) => t(`workouts.calendar.status.${entry.status}`))
    .join(', ')
  return (
    <button
      type="button"
      role="gridcell"
      aria-selected={selected}
      aria-label={[dayText(day, i18n.language), statuses]
        .filter(Boolean)
        .join(': ')}
      onClick={onSelect}
      className={[
        'flex min-h-14 flex-col items-center gap-1 rounded-lg border p-1 text-sm transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        outside ? 'text-muted-foreground/50' : '',
        today ? 'border-workouts' : 'border-transparent',
        selected ? 'bg-accent' : '',
      ].join(' ')}
    >
      <span className="tabular-nums">{dayNumber(day)}</span>
      <span className="flex flex-wrap justify-center gap-1">
        {entries.map((entry) => (
          <span
            key={entry.program_id}
            aria-hidden="true"
            className={`size-2 rounded-full ${STATUS_DOT[entry.status]}`}
          />
        ))}
      </span>
    </button>
  )
}

function Legend() {
  const { t } = useTranslation()
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {LEGEND.map((status) => (
        <li key={status} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${STATUS_DOT[status]}`}
          />
          {t(
            status === 'skipped_sick'
              ? 'workouts.calendar.legendSkipped'
              : `workouts.calendar.status.${status}`,
          )}
        </li>
      ))}
    </ul>
  )
}

/** The phone view: the month's weeks, each day with a workout or a plan as a row. */
function WeekList({
  days,
  month,
  byDay,
  names,
  selected,
  onSelect,
  details,
}: {
  days: string[]
  month: string
  byDay: Map<string, CalendarEntry[]>
  names: Map<string, string>
  selected: string | null
  onSelect: (day: string) => void
  details: (day: string) => React.ReactNode
}) {
  const { t, i18n } = useTranslation()
  const weeks = weeksOf(days)
    .map((week) =>
      week.filter((day) => monthOf(day) === month && byDay.has(day)),
    )
    .filter((week) => week.length > 0)
  if (weeks.length === 0) {
    return (
      <p className="text-muted-foreground">{t('workouts.calendar.empty')}</p>
    )
  }
  return (
    <div className="space-y-4">
      {weeks.map((week) => (
        <ul key={week[0]} className="divide-y rounded-xl border">
          {week.map((day) => (
            <li key={day}>
              <button
                type="button"
                aria-expanded={day === selected}
                onClick={() => onSelect(day)}
                className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="font-medium first-letter:uppercase">
                  {dayText(day, i18n.language)}
                </span>
                <span className="flex flex-col items-end gap-1 text-sm">
                  {(byDay.get(day) ?? []).map((entry) => (
                    <span
                      key={entry.program_id}
                      className="flex items-center gap-2"
                    >
                      <span className="text-muted-foreground">
                        {names.get(entry.program_id)}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`size-2 rounded-full ${STATUS_DOT[entry.status]}`}
                      />
                      {t(`workouts.calendar.status.${entry.status}`)}
                    </span>
                  ))}
                </span>
              </button>
              {day === selected ? (
                <div className="p-2">{details(day)}</div>
              ) : null}
            </li>
          ))}
        </ul>
      ))}
    </div>
  )
}
