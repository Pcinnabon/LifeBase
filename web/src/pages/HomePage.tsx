import { useQueryClient } from '@tanstack/react-query'
import { Inbox } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { checkServer } from '@/api/connection'
import {
  useGetBodyWeightStats,
  useGetPlanDay,
  useGetWorkoutsToday,
  useListWatchlists,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block, RowLink } from '@/components/Block'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { HomeWeight } from '@/health/HomeWeight'
import { isDue, RECENT } from '@/health/weight'
import { OfflineArt } from '@/illustrations/OfflineArt'
import { DayPage } from '@/planner/DayPage'
import { UpdateBanner } from '@/pwa/UpdateBanner'
import { enabledSections } from '@/sections'
import { TimeZoneBanner } from '@/timezone/TimeZoneBanner'
import { InviteDialog } from '@/watchlist/InviteDialog'
import { WATCHLISTS_PAGE } from '@/watchlist/limits'
import { HomeWorkout } from '@/workouts/HomeWorkout'
import { useInOrder } from '@/workouts/programOrder'
import { RefusedChanges } from '@/workouts/RefusedChanges'
import { HomeInvitation } from './HomeInvitation'
import { isFirstVisit } from './HomeVisit'
import { HomeUnrated, HomeWatching } from './HomeWatch'
import { useWaitingInvitation } from './useWaitingInvitation'
import { useWatchTiles } from './useWatchTiles'

/** What needs an answer before anything else. */
function Notices() {
  return (
    <div className="grid gap-3 px-3 empty:hidden md:px-0">
      <UpdateBanner />
      <TimeZoneBanner />
      <RefusedChanges />
    </div>
  )
}

/** An invitation to a watchlist waits over the plan. Joining turns the section on, so it is
 * there without it too. */
function Invitation() {
  const { invitation } = useWaitingInvitation()
  return invitation ? (
    <Block rows>
      <HomeInvitation key={invitation.id} invitation={invitation} />
    </Block>
  ) : null
}

/** Today is the plan of the day. */
export function HomePage() {
  const user = useCurrentUser()
  const { t } = useTranslation('today')
  const sections = enabledSections(user.enabled_sections)
  const setups = isFirstVisit(user.id)
    ? sections.filter((s) => !user.completed_section_setups.includes(s.id))
    : []
  return (
    <>
      <DayPage
        before={
          <>
            <Notices />
            <Invitation />
            {setups.length > 0 ? (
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
            ) : null}
          </>
        }
        after={sections.length > 0 ? <MoreTasks /> : <ChooseSections />}
        missing={<Offline />}
      />
      <InviteDialog />
    </>
  )
}

function ChooseSections() {
  const { t } = useTranslation('today')
  return (
    <Block rows>
      <RowLink
        icon={Inbox}
        to="/sections"
        title={t('choose')}
        detail={t('chooseText')}
      />
    </Block>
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

/** What the sections ask for and the plan does not hold: a workout that goes on, the
 * weight, what to go on watching, ratings. At most three. */
function MoreTasks() {
  const { enabled_sections: enabled } = useCurrentUser()
  const inOrder = useInOrder()
  const workouts = enabled.includes('workouts')
  const watch = enabled.includes('watchlist')
  const health = enabled.includes('health')
  const today = useGetWorkoutsToday({ query: { enabled: workouts } })
  const weights = useGetBodyWeightStats(RECENT, { query: { enabled: health } })
  const lists = useListWatchlists(WATCHLISTS_PAGE, {
    query: { enabled: watch },
  })
  const available = watch ? (lists.data?.items ?? []) : []
  const films = useWatchTiles(available)
  // Only what the page has loaded: asking again here would restart a failed plan.
  const { data: plan } = useGetPlanDay({}, { query: { enabled: false } })
  const retry = useRetry()
  const { t: common } = useTranslation()
  const { t } = useTranslation('today')

  const queries = [
    ...(workouts ? [today] : []),
    ...(health ? [weights] : []),
    ...(watch ? [lists] : []),
    ...films.queries,
  ]
  // They come together, so that no row moves another under a finger.
  if (queries.some((query) => query.isLoading)) return null
  const going = inOrder(today.data?.programs ?? []).filter(
    ({ session }) => session?.open,
  )
  // An evening with a film is planned already.
  const film = plan?.timed.some(
    ({ source_section, status }) =>
      source_section === 'watchlist' && status === 'planned',
  )
    ? undefined
    : films.entry
  const rows = [
    ...going.map((item) => (
      <HomeWorkout
        key={item.program_id}
        item={item}
        date={today.data?.date ?? ''}
      />
    )),
    health && weights.data && isDue(weights.data) && (
      <HomeWeight key="weight" stats={weights.data} />
    ),
    film && <HomeWatching key="film" lists={available} entry={film} />,
    films.count > 0 && (
      <HomeUnrated key="unrated" lists={available} count={films.count} />
    ),
  ]
    .filter(Boolean)
    .slice(0, 3)
  return (
    <>
      {rows.length > 0 ? (
        <Block rows title={t('also')}>
          {rows}
        </Block>
      ) : null}
      {queries.some((query) => query.isLoadingError) ? (
        <Block role="alert" className="flex items-center justify-between gap-4">
          <p>{t('failedPart')}</p>
          <Button variant="secondary" size="sm" onClick={() => void retry()}>
            {common('common.retry')}
          </Button>
        </Block>
      ) : null}
    </>
  )
}

/** No network and no saved plan: saved workouts can still be logged. */
function Offline() {
  const { t: common } = useTranslation()
  const { t } = useTranslation('today')
  const { enabled_sections: enabled } = useCurrentUser()
  const today = useGetWorkoutsToday({
    query: { enabled: enabled.includes('workouts') },
  })
  // Nothing to offer: "This page is not saved".
  if (!today.data) return <PageLoading shape="cards" />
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
