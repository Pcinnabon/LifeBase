import { useGetWatchlist, useListWatchlists } from '@/api/generated'
import { ApiError } from '@/api/http'
import { WATCHLISTS_PAGE } from './limits'

/** One watchlist by the address of a page. What the page of all lists has already loaded
 * is shown at once, also without a network. */
export function useWatchlist(watchlistId: string) {
  const all = useListWatchlists(WATCHLISTS_PAGE)
  const query = useGetWatchlist(watchlistId)
  const known = all.data?.items.find(({ id }) => id === watchlistId)
  return {
    watchlist: query.data ?? known,
    /** There are other lists to go back to. */
    several: (all.data?.total ?? 0) > 1,
    /** Deleted, or the member is no longer in it. */
    gone: query.error instanceof ApiError && query.error.status === 404,
    error: query.error,
    retry: () => void query.refetch(),
  }
}
