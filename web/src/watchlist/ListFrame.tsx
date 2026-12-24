import { useEffect, useEffectEvent, type ReactNode } from 'react'
import { Navigate, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import type { WatchlistResponse } from '@/api/generated'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { useCloseTarget } from '@/layout/closeTarget'
import { Page } from '@/layout/Page'
import { watchlist as section } from '@/sections'
import { useWatchlistCache } from './cache'
import type { LostState } from './lost'
import { useWatchlist } from './useWatchlist'

/** The watchlist is gone: the page of all lists says so. */
export function Lost({ id, name }: { id: string; name?: string }) {
  const cache = useWatchlistCache()
  const forget = useEffectEvent(() => {
    cache.hide(id)
    void cache.forget(id)
  })
  useEffect(() => forget(), [])
  const state: LostState = { lost: name ?? '' }
  return <Navigate to={section.path} replace state={state} />
}

/**
 * A page one level under a watchlist: waits for the list, says why it did not load and
 * leaves when the list is gone. `children` draw the page.
 */
export function ListFrame({
  title,
  back,
  children,
}: {
  title: string
  back: (watchlistId: string) => string
  children: (watchlist: WatchlistResponse) => ReactNode
}) {
  const { t } = useTranslation('watchlist')
  const { watchlistId = '' } = useParams()
  const close = useCloseTarget()
  const { watchlist, gone, error, retry } = useWatchlist(watchlistId)
  if (gone) return <Lost id={watchlistId} name={watchlist?.name} />
  if (watchlist) return children(watchlist)
  return (
    <Page
      title={title}
      section="watchlist"
      back={back(watchlistId)}
      close={close}
      offline={t('offline')}
    >
      {error ? <LoadFailed error={error} onRetry={retry} /> : <PageLoading />}
    </Page>
  )
}
