import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'react-router'
import {
  useGetWorkoutCalendar,
  useListPrograms,
  type CalendarEntry,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block, RowButton, RowLink } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { openedFrom } from '@/layout/goBack'
import { programAddress, sessionAddress, TODAY } from '../addresses'
import { isMonth, monthDays, monthOf } from '../calendarDates'
import { isMissed } from '../calendarStatus'
import { fullDayText, sentence, todayIn } from '../format'
import { programIcon } from '../icons'
import { workoutOf } from '../plan'
import { isSummaryInTurn } from '../programs/words'
import { SectionPage } from '../SectionPage'
import { MonthGrid } from './MonthGrid'
import { PeriodSheet } from './PeriodSheet'
import { ReasonSheet } from './ReasonSheet'

const PROGRAMS_PAGE = { limit: 100 } as const

/** What was done, missed and planned: a month and one of its days. */
export function CalendarPage() {
  const { i18n } = useTranslation()
  const { t } = useTranslation('workouts')
  const { timezone } = useCurrentUser()
  // The month and the day are in the address: a workout opened from here returns to them.
  const [params, setParams] = useSearchParams()
  const localToday = todayIn(timezone)
  const asked = params.get('month')
  const month = isMonth(asked) ? asked : monthOf(localToday)
  const days = monthDays(month).filter((day) => monthOf(day) === month)
  const calendar = useGetWorkoutCalendar({
    from: days[0],
    to: days[days.length - 1],
  })
  const programs = useListPrograms(PROGRAMS_PAGE)
  const [marking, setMarking] = useState(false)

  const today = calendar.data?.today ?? localToday
  const chosen = params.get('day')
  const selected =
    chosen && days.includes(chosen)
      ? chosen
      : days.includes(today)
        ? today
        : days[0]
  const byDay = new Map<string, CalendarEntry[]>()
  for (const entry of calendar.data?.entries ?? []) {
    byDay.set(entry.day, [...(byDay.get(entry.day) ?? []), entry])
  }
  const known = programs.data?.items ?? []
  const routines = new Set(
    known.filter((item) => !isSummaryInTurn(item)).map(({ id }) => id),
  )
  const active = known.filter(({ status }) => status === 'active')
  const entries = byDay.get(selected) ?? []
  const show = (next: Record<string, string>) =>
    setParams(next, { replace: true, preventScrollReset: true })

  return (
    <SectionPage tab="calendar" wide>
      {calendar.isError && !calendar.data ? (
        <LoadFailed
          error={calendar.error}
          onRetry={() => void calendar.refetch()}
        />
      ) : (
        <div className="split">
          <MonthGrid
            month={month}
            today={today}
            selected={selected}
            byDay={byDay}
            onMonth={(next) => show({ month: next })}
            onSelect={(day) => show({ month, day })}
          />
          <div className="grid content-start gap-3">
            {calendar.data ? (
              <Block
                rows
                title={sentence(
                  fullDayText(selected, i18n.language),
                  i18n.language,
                )}
                actions={
                  active.length > 0 ? (
                    <Button
                      variant="secondary"
                      onClick={() => setMarking(true)}
                    >
                      {t('bulk.title')}
                    </Button>
                  ) : null
                }
              >
                {entries.length === 0 ? (
                  <p className="py-3 text-muted-foreground">
                    {t('calendar.nothing')}
                  </p>
                ) : (
                  entries.map((entry) => (
                    <EntryRow
                      key={entry.program_id}
                      entry={entry}
                      today={today}
                      inTurn={!routines.has(entry.program_id)}
                    />
                  ))
                )}
              </Block>
            ) : (
              <PageLoading shape="rows" />
            )}
          </div>
        </div>
      )}
      {marking ? (
        <PeriodSheet
          day={selected}
          today={today}
          programs={active}
          onClose={() => setMarking(false)}
        />
      ) : null}
    </SectionPage>
  )
}

/** One program on the chosen day: what was done opens its record, a missed day asks why,
 * a planned one leads to the program. */
function EntryRow({
  entry,
  today,
  inTurn,
}: {
  entry: CalendarEntry
  today: string
  inTurn: boolean
}) {
  const { t } = useTranslation('workouts')
  const { t: home } = useTranslation('today')
  const location = useLocation()
  const [asking, setAsking] = useState(false)
  const row = {
    section: 'workouts',
    icon: programIcon(inTurn),
    title: entry.program_name,
  }
  const { status, workout_name: name } = entry
  if (isMissed(status)) {
    return (
      <>
        <RowButton
          {...row}
          detail={
            status === 'missed'
              ? t('calendar.addReason')
              : t('calendar.missed', { reason: t(`status.${status}`) })
          }
          aria-haspopup="dialog"
          onClick={() => setAsking(true)}
        />
        {asking ? (
          <ReasonSheet
            entry={entry}
            today={today}
            onClose={() => setAsking(false)}
          />
        ) : null}
      </>
    )
  }
  const workout =
    name === null
      ? null
      : workoutOf(home, entry.program_name, { ...entry, workout_name: name })
  if (entry.session_id) {
    return (
      <RowLink
        {...row}
        detail={[
          workout,
          t('programs.progress', {
            done: entry.done_sets,
            total: entry.total_sets,
          }),
          t(`status.${status}`),
        ]
          .filter(Boolean)
          .join(' · ')}
        to={sessionAddress(entry.session_id)}
        state={openedFrom(location)}
      />
    )
  }
  const now = entry.day === today
  return (
    <RowLink
      {...row}
      detail={[now ? t('calendar.waiting') : t('status.planned'), workout]
        .filter(Boolean)
        .join(' · ')}
      to={now ? TODAY : programAddress(entry.program_id)}
      state={now ? undefined : openedFrom(location)}
    />
  )
}
