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
import { TodayLayout } from '@/layout/TodayLayout'
import { enabledSections } from '@/sections'
import { WATCHLISTS_PAGE } from '@/watchlist/limits'
import { HomeWorkout, HomeWeight } from '@/workouts/HomeSummary'
import { isMissed } from '@/workouts/calendarStatus'
import { useWatchTiles } from './useWatchTiles'
import { HomeCollection } from './HomeCollection'
import { isFirstVisit } from './HomeVisit'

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
      <TodayLayout>
        <div className="mx-auto grid max-w-2xl gap-3">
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
        </div>
      </TodayLayout>
    )
  if (!sections.length)
    return (
      <TodayLayout>
        <div className="mx-auto max-w-2xl space-y-3 rounded-lg bg-card p-5">
          <h2 className="font-heading font-bold">{t('home.emptyTitle')}</h2>
          <p>{t('home.emptyText')}</p>
          <Button asChild variant="secondary">
            <Link to="/sections">{t('home.openSections')}</Link>
          </Button>
        </div>
      </TodayLayout>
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
  const { t } = useTranslation()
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
    <TodayLayout hero={hero}>
      <div className="mx-auto grid max-w-2xl gap-3">
        {tiles}
        {failed ? (
          <p role="alert">{day('failed')}</p>
        ) : pending ? (
          <p role="status">{t('common.loading')}</p>
        ) : (
          !hero && !tiles.length && <h2>{day('done')}</h2>
        )}
      </div>
    </TodayLayout>
  )
}
