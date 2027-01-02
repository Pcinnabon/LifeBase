import { useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { checkServer } from '@/api/connection'
import {
  useGetWorkoutCalendar,
  useGetWorkoutsToday,
  type OpenReminderResponse,
  type PlanItemResponse,
  type TodayProgram,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block, RowLink } from '@/components/Block'
import { PageLoading } from '@/components/PageLoading'
import { Skeleton } from '@/components/Skeleton'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ChooseArt } from '@/illustrations/ChooseArt'
import { DoneArt } from '@/illustrations/DoneArt'
import { OfflineArt } from '@/illustrations/OfflineArt'
import { UnavailableArt } from '@/illustrations/UnavailableArt'
import { Page } from '@/layout/Page'
import type { PageTone } from '@/layout/PageBar'
import { pickNow } from '@/planner/pickNow'
import { PlanHero } from '@/planner/PlanHero'
import { PlanLink } from '@/planner/PlanLink'
import { toneOf } from '@/planner/sources'
import { useHomePlan } from '@/planner/useHomePlan'
import { useMoment } from '@/planner/useMoment'
import { useFriendRequests } from '@/profile/useFriends'
import { useOnline } from '@/pwa/online'
import { UpdateBanner } from '@/pwa/UpdateBanner'
import { Adjusting } from '@/reminders/Adjusting'
import { HomeReminders, ReminderHero } from '@/reminders/HomeReminders'
import { WATCHING } from '@/reminders/kinds'
import { reminderKey, useOpenReminders } from '@/reminders/useOpenReminders'
import { enabledSections } from '@/sections'
import { TimeZoneBanner } from '@/timezone/TimeZoneBanner'
import { InviteDialog } from '@/watchlist/InviteDialog'
import { isMissed } from '@/workouts/calendarStatus'
import { isInTurn } from '@/workouts/plan'
import { nextDay } from '@/workouts/format'
import { HomeWorkout } from '@/workouts/HomeWorkout'
import { useInOrder } from '@/workouts/programOrder'
import { RefusedChanges } from '@/workouts/RefusedChanges'
import { HomeFriends } from './HomeFriends'
import { HomeInvitation } from './HomeInvitation'
import { isFirstVisit } from './HomeVisit'
import { useWaitingInvitation } from './useWaitingInvitation'
import { useWatching } from './useWatchTiles'

/** The main task of the day, in its section's colour. */
interface Hero {
  section: PageTone
  task: ReactNode
}

/** The frame of Today: the bar, the main task joined to it, and what needs an answer. */
function Today({ hero, children }: { hero?: Hero; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <Page
      title={t('nav.today')}
      profile
      tools={<PlanLink />}
      hero={hero?.task}
      section={hero?.section}
    >
      <Notices />
      {children}
      <InviteDialog />
    </Page>
  )
}

function Notices() {
  return (
    <div className="grid gap-3 px-3 empty:hidden md:px-0">
      <UpdateBanner />
      <TimeZoneBanner />
      <RefusedChanges />
    </div>
  )
}

/** Joining a watchlist turns its section on, so an invitation is there without it too. */
function invitationHero(
  invitation: ReturnType<typeof useWaitingInvitation>['invitation'],
): Hero | undefined {
  return invitation
    ? {
        section: 'watchlist',
        task: (
          <HomeInvitation key={invitation.id} invitation={invitation} lead />
        ),
      }
    : undefined
}

export function HomePage() {
  const user = useCurrentUser()
  const { t } = useTranslation('today')
  const { invitation } = useWaitingInvitation()
  const sections = enabledSections(user.enabled_sections)
  const setups = isFirstVisit(user.id)
    ? sections.filter((s) => !user.completed_section_setups.includes(s.id))
    : []
  if (setups.length > 0) {
    return (
      <Today hero={invitationHero(invitation)}>
        <Block rows title={t('first')}>
          {setups.map(({ id, path, icon }) => (
            <RowLink
              key={id}
              section={id}
              icon={icon}
              title={t(`setup.${id}`)}
              detail={t(`setup.${id}Text`)}
              to={path}
            />
          ))}
        </Block>
        <HomeFriends />
      </Today>
    )
  }
  if (sections.length === 0) {
    return (
      <Today hero={invitationHero(invitation)}>
        <HomeFriends />
        <Summary art={<ChooseArt />} title={t('choose')} text={t('chooseText')}>
          <Button asChild>
            <Link to="/sections">{t('openSections')}</Link>
          </Button>
        </Summary>
      </Today>
    )
  }
  return (
    <Adjusting>
      <TodayTasks />
    </Adjusting>
  )
}

/** An open workout goes first, then the first of today's in the member's order. */
function nextTask(items: TodayProgram[]) {
  return (
    items.find((item) => item.session?.open) ??
    items.find((item) => item.scheduled && !item.session)
  )
}

/** The open reminder of the same thing: the plan and the reminders name it alike. */
const reminderOf = (
  item: PlanItemResponse,
  reminders: OpenReminderResponse[],
) =>
  reminders.find(
    ({ kind, ref }) =>
      item.source_ref === ref || item.source_ref?.startsWith(`${kind}:`),
  )

/** Loads again what did not load or could not without a network. */
function useRetry() {
  const queryClient = useQueryClient()
  return () =>
    queryClient.refetchQueries({
      type: 'active',
      predicate: ({ state }) =>
        state.status === 'error' || state.fetchStatus === 'paused',
    })
}

function TodayTasks() {
  const { t } = useTranslation('today')
  const { enabled_sections: enabled } = useCurrentUser()
  const inOrder = useInOrder()
  const workouts = enabled.includes('workouts')
  const watch = enabled.includes('watchlist')

  const today = useGetWorkoutsToday({ query: { enabled: workouts } })
  // Today's plan does not know about skipped days: the calendar does.
  const date = today.data?.date ?? ''
  const calendar = useGetWorkoutCalendar(
    { from: date, to: date },
    { query: { enabled: workouts && !!date } },
  )
  const { invitation, isLoading: asking } = useWaitingInvitation()
  const { requests, isLoading: meeting } = useFriendRequests()
  const open = useOpenReminders()
  const plan = useHomePlan()
  const moment = useMoment()
  const cinema = ({ section }: OpenReminderResponse) => section === 'watchlist'
  const {
    lists,
    entry: film,
    ...watching
  } = useWatching(watch && (open.query.isPending || open.items.some(cinema)))
  // Without the title itself, or the watchlists, there is nothing to open.
  const reminders = open.items.filter((one) =>
    one.kind === WATCHING ? film : !cinema(one) || lists.length > 0,
  )

  const queries = [
    ...(workouts ? [today] : []),
    ...watching.queries,
    open.query,
    plan.query,
  ]
  const loading =
    asking ||
    meeting ||
    calendar.isLoading ||
    queries.some((query) => query.isLoading)
  const failed = queries.some((query) => query.isLoadingError)
  // Waits for the network, so it is not on the device.
  const missing = queries.some((query) => query.isPending && !query.isLoading)

  const skipped = new Set(
    calendar.data?.entries
      .filter((entry) => entry.day === date && isMissed(entry.status))
      .map((entry) => entry.program_id),
  )
  const active = workouts ? inOrder(today.data?.programs ?? []) : []
  const possible = calendar.isLoading
    ? []
    : active.filter(
        (item) => item.session?.open || !skipped.has(item.program_id),
      )
  // One workout in turn and one routine at a time. The one already started goes first, then
  // the one that is higher on the member's list.
  const planned = [true, false]
    .map((turn) => nextTask(possible.filter((item) => isInTurn(item) === turn)))
    .filter((item) => item !== undefined)
    .sort(
      (a, b) =>
        Number(!!b.session) - Number(!!a.session) ||
        active.indexOf(a) - active.indexOf(b),
    )

  // By the clock and the importance, the plan of the day says what leads (pickNow.ts). A
  // workout that has begun goes on whatever the plan says. A workout is drawn by its own
  // section, and one that is over or skipped there does not come back through the plan.
  const programOf = (item: PlanItemResponse) =>
    planned.find(({ program_id }) =>
      item.source_ref?.startsWith(`${program_id}:`),
    )
  // Until all of it is here nothing else leads, so the main task does not change on the eyes.
  const deciding =
    today.isLoading ||
    calendar.isLoading ||
    open.query.isLoading ||
    plan.query.isLoading
  const pick =
    deciding || planned[0]?.session
      ? undefined
      : pickNow(
          plan.items.filter((item) => {
            if (item.source_section === 'workouts') return programOf(item)
            // An errand counts by itself, once the member has taken it from a friend.
            if (item.source_section === 'personal') {
              return item.mine || item.handover === 'taken'
            }
            // Without an hour of its own a reminder stays a reminder, further down.
            return item.start !== null || !reminderOf(item, reminders)
          }),
          plan.now,
          plan.today,
          (item) => planned.findIndex((one) => one === programOf(item)),
        )
  const reminded = pick && reminderOf(pick.item, reminders)
  const planWorkout = pick && programOf(pick.item)
  const workout = pick
    ? planWorkout
    : planned.find(({ session }) => session ?? !deciding)

  let hero: Hero | undefined
  let others = reminders
  if (pick && !planWorkout) {
    others = reminders.filter((one) => one !== reminded)
    hero = {
      section: toneOf(pick.item),
      // An errand can be marked done right here.
      task:
        reminded && pick.item.source_section !== 'personal' ? (
          <ReminderHero
            key={reminderKey(reminded)}
            reminder={reminded}
            today={open.today}
          />
        ) : (
          <PlanHero key={pick.item.id} pick={pick} now={plan.now} />
        ),
    }
  } else if (workout) {
    hero = {
      section: 'workouts',
      task: (
        <HomeWorkout
          key={workout.program_id}
          item={workout}
          date={date}
          when={pick?.item.start ? moment(pick, plan.now) : undefined}
          lead
        />
      ),
    }
  } else if (loading) {
    // What comes next may be more important than what is here already.
    hero = undefined
  } else if (invitation) {
    hero = invitationHero(invitation)
  } else if (reminders.length > 0) {
    // The most important one leads a day without tasks, whatever it is.
    const [first, ...rest] = reminders
    others = rest
    hero = {
      section: first.section,
      task: (
        <ReminderHero
          key={reminderKey(first)}
          reminder={first}
          today={open.today}
        />
      ),
    }
  }
  if (loading) others = []
  const rows = loading
    ? []
    : [
        invitation && (pick ?? workout) && (
          <HomeInvitation key={invitation.id} invitation={invitation} />
        ),
        ...planned
          .filter((item) => item !== workout)
          .map((item) => (
            <HomeWorkout key={item.program_id} item={item} date={date} />
          )),
      ]
        .filter(Boolean)
        .slice(0, 2)

  // Somebody asks to be friends: under the tasks, over the reminders.
  const wanted = !loading && requests.length > 0

  if (!hero && rows.length === 0 && others.length === 0 && !wanted) {
    return (
      <Today>
        {loading ? (
          <Loading />
        ) : failed || missing ? (
          <NotLoaded saved={!!today.data} />
        ) : (
          <AllDone
            tomorrow={active.filter((item) => item.next_date === nextDay(date))}
            planned={workouts}
          />
        )}
      </Today>
    )
  }
  // Everything but the main task is done: the page says so instead of standing empty.
  const alone =
    rows.length === 0 && others.length === 0 && !wanted && !loading && !failed
  const rest = plan.items.some(
    (item) =>
      item.status === 'planned' &&
      item.kind !== 'work' &&
      item !== pick?.item &&
      !(workout && item.source_ref?.startsWith(`${workout.program_id}:`)),
  )
  return (
    <Today hero={hero}>
      {rows.length > 0 ? <Block rows>{rows}</Block> : null}
      {alone && !missing && !rest ? (
        <Summary art={<DoneArt />} title={t('rest')} text={t('restText')} />
      ) : null}
      {wanted ? <HomeFriends /> : null}
      <HomeReminders reminders={others} today={open.today} />
      {loading ? <Skeleton shape="cards" count={1} /> : null}
      {failed ? <PartFailed /> : null}
    </Today>
  )
}

function Loading() {
  const { t } = useTranslation('today')
  const online = useOnline()
  if (!online) return <PageLoading shape="cards" />
  return (
    <Block title={t('loading')}>
      <Skeleton shape="cards" className="-mx-4 -my-3" />
    </Block>
  )
}

/** Nothing to show: no network, or the server did not answer. */
function NotLoaded({ saved }: { saved: boolean }) {
  const { t: common } = useTranslation()
  const { t } = useTranslation('today')
  const online = useOnline()
  const retry = useRetry()
  if (online) {
    return (
      <Summary
        alert
        art={<UnavailableArt />}
        title={t('failed')}
        text={t('failedText')}
      >
        <Button onClick={() => void retry()}>{common('common.retry')}</Button>
      </Summary>
    )
  }
  // Without saved workouts there is nothing to offer: "This page is not saved".
  if (!saved) return <PageLoading shape="cards" />
  return (
    <Summary
      art={<OfflineArt />}
      title={common('network.offline')}
      text={t('offlineText')}
    >
      <Button asChild>
        <Link to="/workouts">{common('sections.workouts.title')}</Link>
      </Button>
      <Button variant="secondary" onClick={() => void checkServer()}>
        {common('common.retry')}
      </Button>
    </Summary>
  )
}

function PartFailed() {
  const { t: common } = useTranslation()
  const { t } = useTranslation('today')
  const retry = useRetry()
  return (
    <Block role="alert" className="flex items-center justify-between gap-4">
      <p>{t('failedPart')}</p>
      <Button variant="secondary" size="sm" onClick={() => void retry()}>
        {common('common.retry')}
      </Button>
    </Block>
  )
}

/** Nothing left for today, and what tomorrow brings. */
function AllDone({
  tomorrow,
  planned,
}: {
  tomorrow: TodayProgram[]
  /** The member trains here, so an empty tomorrow is worth a word. */
  planned: boolean
}) {
  const { t } = useTranslation('today')
  return (
    <>
      <Summary
        art={<DoneArt />}
        title={t('done')}
        text={
          planned && tomorrow.length === 0
            ? t('nothingTomorrow')
            : t('doneText')
        }
      />
      {tomorrow.length > 0 ? (
        <section className="grid gap-2 px-4 md:px-0" data-section="workouts">
          <h2 className="pb-1 text-base font-bold">{t('tomorrow')}</h2>
          <ol className="grid gap-2">
            {tomorrow.slice(0, 3).map((item, index) => (
              <li
                key={item.program_id}
                className="flex min-h-15 items-center gap-3 rounded-xl bg-card px-3.5 py-3 font-medium"
              >
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-tone-container text-sm font-bold text-on-tone-container"
                >
                  {index + 1}
                </span>
                <span className="min-w-0 break-words">{item.name}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </>
  )
}
