import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation } from 'react-router'
import {
  useGetWorkoutCalendar,
  useGetWorkoutsToday,
  type CalendarStatus,
  type TodayProgram,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block, Row, RowButton, RowLink } from '@/components/Block'
import { Lead } from '@/components/Lead'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { LiftArt } from '@/illustrations/LiftArt'
import { openedFrom } from '@/layout/goBack'
import { workouts as section } from '@/sections'
import { sessionAddress } from '../addresses'
import { isMissed } from '../calendarStatus'
import { fullDayText, nextDay, dayMonthText, sentence } from '../format'
import { programIcon } from '../icons'
import { NewActivitySheet } from '../programs/NewActivitySheet'
import { countSets, isInTurn, versionsOf, workoutOf } from '../plan'
import { useInOrder } from '../programOrder'
import { RefusedChanges } from '../RefusedChanges'
import { SectionPage } from '../SectionPage'
import { StartDialog } from '../StartDialog'
import { useBegin } from '../useBegin'
import { ChooseSheet } from './ChooseSheet'
import { Offer } from './Offer'

/** The first page of the section: what to do today. The first visit opens the setup. */
export function TodayPage() {
  const { t } = useTranslation('workouts')
  const user = useCurrentUser()
  if (!user.completed_section_setups.includes(section.id)) {
    return <Navigate to={section.setupPath} replace />
  }
  return (
    <SectionPage tab="today" offline={t('today.offline')}>
      <Today />
    </SectionPage>
  )
}

/** "Tomorrow", "Wednesday, June 16". */
function useDayName(today: string) {
  const { t, i18n } = useTranslation('workouts')
  return (day: string) =>
    day === nextDay(today)
      ? t('today.tomorrow')
      : fullDayText(day, i18n.language)
}

function Today() {
  const today = useGetWorkoutsToday()
  const inOrder = useInOrder()
  // The plan of the day does not know about skipped days: the calendar does.
  const date = today.data?.date ?? ''
  const calendar = useGetWorkoutCalendar(
    { from: date, to: date },
    { query: { enabled: !!date } },
  )
  if (today.isError && !today.data) {
    return (
      <LoadFailed error={today.error} onRetry={() => void today.refetch()} />
    )
  }
  if (!today.data || calendar.isLoading) return <PageLoading shape="cards" />
  const skipped = new Map(
    calendar.data?.entries
      .filter(({ day, status }) => day === date && isMissed(status))
      .map((entry) => [entry.program_id, entry.status]),
  )
  return (
    <Tasks
      date={date}
      programs={inOrder(today.data.programs)}
      skipped={skipped}
    />
  )
}

function Tasks({
  date,
  programs,
  skipped,
}: {
  date: string
  programs: TodayProgram[]
  /** Programs whose day today is marked as skipped, with the reason. */
  skipped: ReadonlyMap<string, CalendarStatus>
}) {
  const [adding, setAdding] = useState(false)
  const { t } = useTranslation('workouts')
  if (programs.length === 0) {
    return (
      <>
        <Summary
          art={<LiftArt />}
          title={t('today.emptyTitle')}
          text={t('today.emptyText')}
        >
          <Button onClick={() => setAdding(true)}>
            <Plus />
            {t('today.add')}
          </Button>
        </Summary>
        <NewActivitySheet open={adding} onOpenChange={setAdding} />
      </>
    )
  }
  const opened = programs.filter(({ session }) => session?.open)
  const waiting = programs.filter(
    ({ program_id, scheduled, session }) =>
      scheduled && !session && !skipped.has(program_id),
  )
  const finished = programs.filter(({ session }) => session && !session.open)
  const others = programs.filter(
    ({ program_id, scheduled, session }) =>
      !session && (!scheduled || skipped.has(program_id)),
  )
  const [lead, ...rest] = [...opened, ...waiting]
  const offered = programs.find(
    ({ break_days, progress }) => break_days !== null || progress.over,
  )
  return (
    <>
      <Block className="empty:hidden">
        <RefusedChanges />
      </Block>
      {offered ? <Offer item={offered} /> : null}
      {lead ? (
        <LeadTask key={lead.program_id} item={lead} date={date} />
      ) : (
        <NothingLeft date={date} programs={programs} finished={finished} />
      )}
      {rest.length + finished.length > 0 ? (
        <Block rows>
          {rest.map((item) => (
            <WaitingRow key={item.program_id} item={item} />
          ))}
          {finished.map((item) => (
            <SessionRow key={item.program_id} item={item} />
          ))}
        </Block>
      ) : null}
      {others.length > 0 ? (
        <Others date={date} items={others} skipped={skipped} />
      ) : null}
    </>
  )
}

/** The main task: the open workout, or the first one of today. */
function LeadTask({ item, date }: { item: TodayProgram; date: string }) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('workouts')
  const { t: day } = useTranslation('today')
  const location = useLocation()
  const { start, begin } = useBegin(item)
  const [choosing, setChoosing] = useState(false)
  const { session, choices } = item
  if (session) {
    return (
      <Block
        actions={
          <Button asChild className="lg:min-w-50">
            <Link to={sessionAddress(session.id)} state={openedFrom(location)}>
              {s('today.resume')}
            </Link>
          </Button>
        }
      >
        <Lead title={item.name} caption={s('today.open')}>
          {s('today.openSets', {
            done: session.done_sets,
            total: session.total_sets,
          })}
        </Lead>
      </Block>
    )
  }
  const [plan] = choices
  return (
    <Block
      actions={
        <>
          <Button
            className="lg:min-w-50"
            pending={start.isPending && !choosing}
            onClick={() => begin()}
          >
            {s('today.start')}
          </Button>
          {choices.length > 1 ? (
            <Button
              variant="ghost"
              aria-haspopup="dialog"
              onClick={() => setChoosing(true)}
            >
              {s('today.another')}
            </Button>
          ) : null}
        </>
      }
    >
      <Lead
        title={item.name}
        caption={s('today.date', { date: dayMonthText(date, i18n.language) })}
      >
        {[
          workoutOf(day, item.name, plan),
          plan.total === null
            ? null
            : s('today.place', { number: plan.number, total: plan.total }),
          s('load.sets', { count: countSets(plan.stages) }),
          s('load.minutes', { count: plan.minutes }),
        ]
          .filter(Boolean)
          .join(' · ')}
      </Lead>
      {start.error && !choosing ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, start.error)}
        </p>
      ) : null}
      <ChooseSheet
        item={item}
        start={start}
        begin={begin}
        open={choosing}
        onOpenChange={setChoosing}
      />
    </Block>
  )
}

/** Nothing is waiting: everything is done, or it is a day off. */
function NothingLeft({
  date,
  programs,
  finished,
}: {
  date: string
  programs: TodayProgram[]
  finished: TodayProgram[]
}) {
  const { t, i18n } = useTranslation('workouts')
  const dayName = useDayName(date)
  // A routine of every day comes tomorrow anyway: the next workout in turn is the news.
  const inTurn = programs.filter(isInTurn)
  const [next] = (inTurn.length > 0 ? inTurn : programs).toSorted((a, b) =>
    a.next_date.localeCompare(b.next_date),
  )
  return (
    <Block>
      <Lead
        title={t(finished.length > 0 ? 'today.done' : 'today.rest')}
        caption={t('today.date', { date: dayMonthText(date, i18n.language) })}
      >
        {t('today.next', { name: next.name, day: dayName(next.next_date) })}
      </Lead>
    </Block>
  )
}

function rowOf(item: TodayProgram) {
  return {
    section: 'workouts',
    icon: programIcon(isInTurn(item)),
    title: item.name,
  }
}

/** Another workout of today: a tap asks before it starts. */
function WaitingRow({ item }: { item: TodayProgram }) {
  const { t } = useTranslation('workouts')
  const { t: day } = useTranslation('today')
  const { start, begin } = useBegin(item)
  const [open, setOpen] = useState(false)
  if (item.session) return <SessionRow item={item} />
  const { full, short } = versionsOf(item)
  return (
    <>
      <RowButton
        {...rowOf(item)}
        detail={[
          workoutOf(day, item.name, full),
          short
            ? t('today.shortToo', { full: full.minutes, short: short.minutes })
            : t('load.minutes', { count: full.minutes }),
        ]
          .filter(Boolean)
          .join(' · ')}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      />
      <StartDialog
        item={item}
        start={start}
        begin={begin}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  )
}

/** A workout of today that is open or finished. */
function SessionRow({ item }: { item: TodayProgram }) {
  const { t } = useTranslation('workouts')
  const location = useLocation()
  const { session } = item
  if (!session) return null
  const { done_sets: done, total_sets: total } = session
  return (
    <RowLink
      {...rowOf(item)}
      detail={
        session.open
          ? t('today.openSets', { done, total })
          : t('today.result', {
              done,
              total,
              verdict: t(
                session.status === 'done'
                  ? 'today.counted'
                  : 'today.notCounted',
              ),
            })
      }
      to={sessionAddress(session.id)}
      state={openedFrom(location)}
    />
  )
}

/** Programs with no workout today: any of them can still be started. */
function Others({
  date,
  items,
  skipped,
}: {
  date: string
  items: TodayProgram[]
  skipped: ReadonlyMap<string, CalendarStatus>
}) {
  const { t, i18n } = useTranslation('workouts')
  return (
    <Block rows title={t('today.notScheduled')}>
      {items.map((item) => (
        <OtherProgram
          key={item.program_id}
          item={item}
          alone={items.length === 1}
          detail={
            skipped.has(item.program_id)
              ? t(`status.${skipped.get(item.program_id) ?? 'missed'}`)
              : item.next_date === nextDay(date)
                ? sentence(t('today.tomorrow'), i18n.language)
                : sentence(
                    fullDayText(item.next_date, i18n.language),
                    i18n.language,
                  )
          }
        />
      ))}
    </Block>
  )
}

function OtherProgram({
  item,
  detail,
  alone,
}: {
  item: TodayProgram
  detail: string
  /** The only one has its button in sight. */
  alone: boolean
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const { start, begin } = useBegin(item)
  const [open, setOpen] = useState(false)
  const dialog = (
    <StartDialog
      item={item}
      start={start}
      begin={begin}
      submit={s('today.startToday')}
      open={open}
      onOpenChange={setOpen}
    />
  )
  if (!alone) {
    return (
      <>
        <RowButton
          {...rowOf(item)}
          detail={detail}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        />
        {dialog}
      </>
    )
  }
  return (
    <div className="grid pb-3">
      <Row {...rowOf(item)} detail={detail} />
      {start.error ? (
        <p role="alert" className="pb-2 text-sm text-destructive">
          {errorMessage(t, start.error)}
        </p>
      ) : null}
      <Button
        variant="secondary"
        className="lg:justify-self-start"
        pending={start.isPending}
        onClick={() => begin()}
      >
        {s('today.startToday')}
      </Button>
    </div>
  )
}
