import { useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { checkServer } from '@/api/connection'
import {
  useGetBodyWeightStats,
  useGetWorkoutCalendar,
  useGetWorkoutsToday,
  useListWatchlists,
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
import { useOnline } from '@/pwa/online'
import { UpdateBanner } from '@/pwa/UpdateBanner'
import { enabledSections } from '@/sections'
import { TimeZoneBanner } from '@/timezone/TimeZoneBanner'
import { InviteDialog } from '@/watchlist/InviteDialog'
import { WATCHLISTS_PAGE } from '@/watchlist/limits'
import { BreakOfferNotice } from '@/workouts/BreakOfferNotice'
import { isMissed } from '@/workouts/calendarStatus'
import { nextDay } from '@/workouts/format'
import { HomeWeight } from '@/workouts/HomeWeight'
import { HomeWorkout } from '@/workouts/HomeWorkout'
import { useInOrder } from '@/workouts/programOrder'
import { RefusedChanges } from '@/workouts/RefusedChanges'
import { isFirstVisit } from './HomeVisit'
import { HomeUnrated, HomeWatching } from './HomeWatch'
import { useWatchTiles } from './useWatchTiles'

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

export function HomePage() {
  const user = useCurrentUser()
  const { t } = useTranslation('today')
  const sections = enabledSections(user.enabled_sections)
  const setups = isFirstVisit(user.id)
    ? sections.filter((s) => !user.completed_section_setups.includes(s.id))
    : []
  if (setups.length > 0) {
    return (
      <Today>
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
      </Today>
    )
  }
  if (sections.length === 0) {
    return (
      <Today>
        <Summary art={<ChooseArt />} title={t('choose')} text={t('chooseText')}>
          <Button asChild>
            <Link to="/sections">{t('openSections')}</Link>
          </Button>
        </Summary>
      </Today>
    )
  }
  return <TodayTasks />
}

/** An open workout goes first, then the first of today's in the member's order. */
function nextTask(items: TodayProgram[]) {
  return (
    items.find((item) => item.session?.open) ??
    items.find((item) => item.scheduled && !item.session)
  )
}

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
  const weights = useGetBodyWeightStats(
    { period: 'month' },
    { query: { enabled: workouts } },
  )
  const lists = useListWatchlists(WATCHLISTS_PAGE, {
    query: { enabled: watch },
  })
  const available = watch ? (lists.data?.items ?? []) : []
  const films = useWatchTiles(available)

  const queries = [
    ...(workouts ? [today, weights] : []),
    ...(watch ? [lists] : []),
    ...films.queries,
  ]
  const loading = calendar.isLoading || queries.some((query) => query.isLoading)
  const failed = queries.some((query) => query.isLoadingError)
  // Waits for the network, so it is not on the device.
  const missing = queries.some((query) => query.isPending && !query.isLoading)

  const skipped = new Set(
    calendar.data?.entries
      .filter((entry) => entry.day === date && isMissed(entry.status))
      .map((entry) => entry.program_id),
  )
  const active = workouts ? inOrder(today.data?.programs ?? []) : []
  const open = calendar.isLoading
    ? []
    : active.filter(
        (item) => item.session?.open || !skipped.has(item.program_id),
      )
  // One workout and one practice at a time; the one already started goes first.
  const planned = (['program', 'practice'] as const)
    .map((kind) => nextTask(open.filter((item) => item.kind === kind)))
    .filter((item) => item !== undefined)
    .sort((a, b) => Number(!!b.session) - Number(!!a.session))
  const [workout] = planned

  const stats = workouts ? weights.data : undefined
  const weigh =
    stats &&
    (stats.latest || stats.goal_kg !== null) &&
    stats.latest?.date !== stats.last
      ? stats
      : undefined
  const film = films.entry

  let hero: Hero | undefined
  if (workout) {
    hero = {
      section: 'workouts',
      task: (
        <HomeWorkout key={workout.program_id} item={workout} date={date} lead />
      ),
    }
  } else if (loading) {
    // What comes next may be more important than what is here already.
    hero = undefined
  } else if (weigh) {
    hero = { section: 'health', task: <HomeWeight stats={weigh} lead /> }
  } else if (film) {
    hero = {
      section: 'watchlist',
      task: <HomeWatching lists={available} entry={film} lead />,
    }
  }
  const rows = loading
    ? []
    : [
        ...planned
          .slice(1)
          .map((item) => (
            <HomeWorkout key={item.program_id} item={item} date={date} />
          )),
        film && hero?.section !== 'watchlist' && (
          <HomeWatching key="film" lists={available} entry={film} />
        ),
        weigh && hero?.section !== 'health' && (
          <HomeWeight key="weight" stats={weigh} />
        ),
        films.count > 0 && (
          <HomeUnrated key="unrated" lists={available} count={films.count} />
        ),
      ]
        .filter(Boolean)
        .slice(0, 2)
  const offer = planned.find((item) => item.break_offer)

  if (!hero && rows.length === 0) {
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
  return (
    <Today hero={hero}>
      {offer?.break_offer ? (
        <Block data-section="workouts">
          <BreakOfferNotice
            programId={offer.program_id}
            offer={offer.break_offer}
          />
        </Block>
      ) : null}
      {rows.length > 0 ? <Block rows>{rows}</Block> : null}
      {loading ? <Skeleton shape="cards" count={1} /> : null}
      {failed ? <PartFailed /> : null}
    </Today>
  )
}

function Loading() {
  const { t } = useTranslation('today')
  const online = useOnline()
  return (
    <>
      {online ? (
        <h2 className="px-4 pt-2 text-base font-bold md:px-0">
          {t('loading')}
        </h2>
      ) : null}
      <PageLoading shape="cards" />
    </>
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
