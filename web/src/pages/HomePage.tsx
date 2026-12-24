import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { useCurrentUser } from '@/auth/session'
import {
  type TodayProgram,
  useGetBodyWeightStats,
  useGetWorkoutsToday,
  useGetWorkoutCalendar,
  useListWatchlists,
} from '@/api/generated'
import { Button } from '@/components/ui/button'
import { PageLoading } from '@/components/PageLoading'
import { Skeleton } from '@/components/Skeleton'
import { Page } from '@/layout/Page'
import { UpdateBanner } from '@/pwa/UpdateBanner'
import { TimeZoneBanner } from '@/timezone/TimeZoneBanner'
import { RefusedChanges } from '@/workouts/RefusedChanges'
import { enabledSections } from '@/sections'
import { InviteDialog } from '@/watchlist/InviteDialog'
import { WATCHLISTS_PAGE } from '@/watchlist/limits'
import { HomeWorkout, HomeWeight } from '@/workouts/HomeSummary'
import { isMissed } from '@/workouts/calendarStatus'
import { useWatchTiles } from './useWatchTiles'
import { HomeCollection } from './HomeCollection'
import { isFirstVisit } from './HomeVisit'

/** The frame of Today: the bar, the main task joined to it, and what needs an answer. */
function Today({ hero, children }: { hero?: ReactNode; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <Page
      title={t('nav.today')}
      profile
      hero={hero}
      section={hero ? 'workouts' : undefined}
      className="px-3 md:px-6"
    >
      <UpdateBanner />
      <TimeZoneBanner />
      <RefusedChanges />
      {children}
      <InviteDialog />
    </Page>
  )
}

export function HomePage() {
  const user = useCurrentUser()
  const { t } = useTranslation()
  const { t: day } = useTranslation('today')
  const sections = enabledSections(user.enabled_sections)
  const tasks = isFirstVisit(user.id)
    ? sections.filter((s) => !user.completed_section_setups.includes(s.id))
    : []
  if (tasks.length)
    return (
      <Today>
        {tasks.map(({ id, path, icon: Icon, title }) => (
          <Link
            key={id}
            data-section={id}
            to={path}
            className="flex items-center gap-3 rounded-lg border bg-card p-4 text-left font-medium"
          >
            <span className="rounded-md bg-tone-container p-3 text-on-tone-container">
              <Icon />
            </span>
            <span className="flex-1">
              {id === 'watchlist'
                ? day('create')
                : day('setup', { section: t(title) })}
            </span>
            <ChevronRight />
          </Link>
        ))}
        <p className="text-sm text-muted-foreground">{day('todayOnly')}</p>
      </Today>
    )
  if (!sections.length)
    return (
      <Today>
        <div className="space-y-3 rounded-lg bg-card p-5">
          <h2 className="font-heading font-bold">{t('home.emptyTitle')}</h2>
          <p>{t('home.emptyText')}</p>
          <Button asChild variant="secondary">
            <Link to="/sections">{t('home.openSections')}</Link>
          </Button>
        </div>
      </Today>
    )
  return <TodayTasks />
}

function nextTask(items: TodayProgram[], kind: TodayProgram['kind']) {
  const matching = items.filter((item) => item.kind === kind)
  return (
    matching.find((item) => item.session?.open) ??
    matching.find((item) => item.scheduled && !item.session)
  )
}

function TodayTasks() {
  const { enabled_sections: enabled, workout_program_order: order } =
    useCurrentUser()
  const { t: day } = useTranslation('today')
  const workouts = enabled.includes('workouts')
  const today = useGetWorkoutsToday({ query: { enabled: workouts } })
  // Today's plan excludes missed marks from sessions. The calendar records them.
  const date = today.data?.date ?? ''
  const calendar = useGetWorkoutCalendar(
    { from: date, to: date },
    { query: { enabled: workouts && !!date } },
  )
  const skipped = new Set(
    calendar.data?.entries
      .filter((entry) => entry.day === date && isMissed(entry.status))
      .map((entry) => entry.program_id),
  )
  const weights = useGetBodyWeightStats(
    { period: 'month' },
    { query: { enabled: workouts } },
  )
  const watch = enabled.includes('watchlist')
  const lists = useListWatchlists(WATCHLISTS_PAGE, {
    query: { enabled: watch },
  })
  const available = watch ? (lists.data?.items ?? []) : []
  const films = useWatchTiles(available)
  const rank = new Map((order ?? []).map((id, index) => [id, index]))
  const programs = workouts
    ? (today.data?.programs ?? [])
        .filter((item) => item.session?.open || !skipped.has(item.program_id))
        .sort(
          (a, b) =>
            (rank.get(a.program_id) ?? rank.size) -
            (rank.get(b.program_id) ?? rank.size),
        )
    : []
  const lead = nextTask(programs, 'program')
  const practice = nextTask(programs, 'practice')
  const stats = workouts ? weights.data : undefined
  const hero = lead && today.data && (
    <HomeWorkout key={lead.program_id} item={lead} date={today.data.date} />
  )
  const tiles = [
    films.entry && (
      <HomeCollection
        key="now"
        lists={available}
        mode="now"
        entry={films.entry}
      />
    ),
    practice && today.data && (
      <HomeWorkout
        key={practice.program_id}
        item={practice}
        date={today.data.date}
      />
    ),
    stats &&
      (stats.latest || stats.goal_kg !== null) &&
      stats.latest?.date !== stats.last && (
        <HomeWeight key={stats.last} stats={stats} />
      ),
    films.count > 0 && (
      <HomeCollection
        key="unrated"
        lists={available}
        mode="unrated"
        count={films.count}
      />
    ),
  ]
    .filter(Boolean)
    .slice(0, hero ? 2 : 3)
  const queries = [
    ...(workouts ? [today, weights] : []),
    ...(watch ? [lists] : []),
  ]
  const failed = queries.some((q) => q.isError) || films.error
  const pending = queries.some((q) => q.isPending) || films.pending
  return (
    <Today hero={hero}>
      {tiles}
      {failed ? (
        <p role="alert">{day('failed')}</p>
      ) : pending ? (
        hero || tiles.length ? (
          <Skeleton shape="cards" count={1} />
        ) : (
          <PageLoading shape="cards" />
        )
      ) : (
        !hero && !tiles.length && <h2>{day('done')}</h2>
      )}
    </Today>
  )
}
