import { Plus, Search, Settings, Settings2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Link,
  useLocation,
  useMatch,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router'
import {
  TitleStatus,
  type TitleResponse,
  type WatchlistResponse,
} from '@/api/generated'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { PopcornIllustration } from '@/illustrations/Popcorn'
import { BarAction, FloatingAction } from '@/layout/BarAction'
import { BarTabs } from '@/layout/BarTabs'
import { useCloseTarget } from '@/layout/closeTarget'
import { openedFrom } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useOnline } from '@/pwa/online'
import { watchlist as section } from '@/sections'
import { addAddress, listAddress, settingsAddress } from './addresses'
import {
  extraFilterCount,
  narrowingFilterCount,
  readFilters,
  writeFilters,
  type EntryFilters,
} from './entries/filters'
import { FiltersSheet } from './entries/FiltersSheet'
import { QuickRateSheet } from './entries/QuickRate'
import { Films } from './Films'
import { Lost } from './ListFrame'
import { ListSearch } from './ListSearch'
import { PickTitle, TitlePage, TitlePanel } from './TitlePage'
import { useWatchlist } from './useWatchlist'
import { voiceOf } from './voice'

/**
 * One watchlist. The card of a title has an address of its own: on a phone it is a page,
 * on a computer it stands beside the list.
 */
export function WatchlistPage() {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const { watchlistId = '' } = useParams()
  const titleId = useMatch('/watchlist/:watchlistId/titles/:titleId')?.params
    .titleId
  const wide = useMediaQuery('(min-width: 60rem)')
  const close = useCloseTarget()
  const { watchlist, several, gone, error, retry } = useWatchlist(watchlistId)

  if (gone) return <Lost id={watchlistId} name={watchlist?.name} />
  if (!watchlist) {
    return (
      <Page
        title={t(section.title)}
        section="watchlist"
        close={close}
        offline={s('offline')}
        className="max-w-310 md:px-8"
      >
        {error ? (
          <LoadFailed error={error} onRetry={retry} />
        ) : (
          <PageLoading shape="posters" />
        )}
      </Page>
    )
  }
  if (titleId && !wide) {
    return <TitlePage watchlist={watchlist} titleId={titleId} />
  }
  return (
    <List
      key={watchlist.id}
      watchlist={watchlist}
      several={several}
      titleId={titleId}
      wide={wide}
    />
  )
}

function List({
  watchlist,
  several,
  titleId,
  wide,
}: {
  watchlist: WatchlistResponse
  several: boolean
  titleId?: string
  wide: boolean
}) {
  const { t } = useTranslation('watchlist')
  const close = useCloseTarget()
  const online = useOnline()
  const location = useLocation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [filtering, setFiltering] = useState(false)
  const [rating, setRating] = useState(false)
  const [first, setFirst] = useState<TitleResponse>()

  const filters = readFilters(params)
  const { state } = location
  const change = useCallback(
    (next: EntryFilters) =>
      setParams(writeFilters(next), { replace: true, state }),
    [setParams, state],
  )
  // On a phone the search takes the place of the name and Back leaves it.
  const searching = !wide && filters.q !== undefined
  const { q: _, ...withoutSearch } = filters
  const quiet = `?${writeFilters(withoutSearch).toString()}`
  const search = (
    <ListSearch
      cover={searching}
      value={filters.q ?? ''}
      onChange={(q) => change({ ...filters, q: q || (wide ? undefined : '') })}
    />
  )

  const counts = watchlist.title_counts
  const empty = counts.total === 0
  const voice = voiceOf(watchlist)
  const extra = extraFilterCount(filters)
  const add = {
    to: addAddress(watchlist.id),
    state: openedFrom(location),
  }
  const settings = (
    <Button asChild variant="ghost" size="icon">
      <Link
        to={settingsAddress(watchlist.id)}
        state={openedFrom(location)}
        aria-label={t('list.settings')}
      >
        <Settings />
      </Link>
    </Button>
  )
  const looking = !!filters.q || narrowingFilterCount(filters) > 0
  const panel = !wide ? null : titleId ? (
    <TitlePanel watchlist={watchlist} titleId={titleId} />
  ) : looking ? null : (
    <PickTitle watchlistId={watchlist.id} />
  )

  return (
    <Page
      title={watchlist.name}
      sub={
        watchlist.member_count > 1
          ? t('members', { count: watchlist.member_count })
          : t('onlyMe')
      }
      large={!searching}
      section="watchlist"
      // The only list is the main page of the section, one of several is inside it.
      {...(searching
        ? { back: listAddress(watchlist.id) + quiet }
        : several
          ? { back: section.path }
          : { close })}
      offline={t('offline')}
      search={searching ? search : undefined}
      tools={
        searching ? null : empty ? (
          settings
        ) : (
          <>
            {wide ? (
              <>
                {search}
                <BarAction
                  icon={Settings2}
                  label={t('list.filters')}
                  count={extra}
                  onSelect={() => setFiltering(true)}
                />
                {online ? (
                  <BarAction main icon={Plus} label={t('list.add')} {...add} />
                ) : null}
              </>
            ) : (
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('list.search')}
                onClick={() =>
                  // At once, so the field takes the focus inside the tap and the
                  // keyboard of an iPhone opens.
                  void navigate(
                    { search: writeFilters({ ...filters, q: '' }).toString() },
                    { state: openedFrom(location), flushSync: true },
                  )
                }
              >
                <Search />
              </Button>
            )}
            {settings}
          </>
        )
      }
      tabs={
        empty ? undefined : (
          <BarTabs
            label={t('list.tabs')}
            current={filters.status ?? 'all'}
            tabs={[
              {
                id: 'all',
                label: t('list.all'),
                count: counts.total,
                onSelect: () => change({ ...filters, status: undefined }),
              },
              ...Object.values(TitleStatus).map((status) => ({
                id: status,
                label: t(`status.${voice}.${status}`),
                count: counts[status],
                onSelect: () => change({ ...filters, status }),
              })),
            ]}
            pinned={
              wide ? undefined : (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-haspopup="dialog"
                  aria-label={
                    extra > 0
                      ? `${t('list.filters')}: ${extra}`
                      : t('list.filters')
                  }
                  onClick={() => setFiltering(true)}
                >
                  <Settings2 />
                  {extra > 0 ? <b aria-hidden="true">{extra}</b> : null}
                </Button>
              )
            }
          />
        )
      }
      className="max-w-310 pb-24 md:px-8"
    >
      {empty ? (
        <Summary
          art={<PopcornIllustration className="h-44 w-full" />}
          title={t('list.emptyTitle')}
          text={t('list.emptyText')}
        >
          {online ? (
            <Button asChild>
              <Link {...add}>{t('list.addFirst')}</Link>
            </Button>
          ) : null}
        </Summary>
      ) : (
        <Films
          watchlist={watchlist}
          filters={filters}
          onChange={change}
          openId={titleId}
          panel={panel}
          onRate={
            online
              ? (title) => {
                  setFirst(title)
                  setRating(true)
                }
              : undefined
          }
        />
      )}
      {online && !empty && !searching ? (
        <FloatingAction icon={Plus} label={t('list.add')} {...add} />
      ) : null}
      <FiltersSheet
        watchlistId={watchlist.id}
        filters={filters}
        onChange={change}
        open={filtering}
        onOpenChange={setFiltering}
      />
      <QuickRateSheet
        watchlistIds={[watchlist.id]}
        first={first}
        open={rating}
        onOpenChange={setRating}
      />
    </Page>
  )
}
