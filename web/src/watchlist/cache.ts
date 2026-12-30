import { useQueryClient } from '@tanstack/react-query'
import {
  getGetWatchlistQueryKey,
  getListWatchlistsQueryKey,
  type WatchlistPage,
  type WatchlistResponse,
} from '@/api/generated'

/** Keeps the cached watchlists in step after a change. */
export function useWatchlistCache() {
  const queryClient = useQueryClient()
  return {
    /** A watchlist was created or renamed. */
    store(watchlist: WatchlistResponse) {
      queryClient.setQueryData(getGetWatchlistQueryKey(watchlist.id), watchlist)
      void queryClient.invalidateQueries({
        queryKey: getListWatchlistsQueryKey(),
      })
    },
    /** Takes a watchlist that is gone out of the page of all lists at once. */
    hide(watchlistId: string) {
      queryClient.setQueriesData<WatchlistPage>(
        { queryKey: getListWatchlistsQueryKey() },
        (lists) => {
          if (!lists) return lists
          const items = lists.items.filter(({ id }) => id !== watchlistId)
          const gone = lists.items.length - items.length
          return { ...lists, items, total: lists.total - gone }
        },
      )
    },
    /** The user no longer sees a watchlist (deleted, left or closed for them). Only for the
     * page of all lists: an open page of this watchlist would ask for it again. */
    forget(watchlistId: string) {
      queryClient.removeQueries({
        queryKey: getGetWatchlistQueryKey(watchlistId),
      })
      return queryClient.invalidateQueries({
        queryKey: getListWatchlistsQueryKey(),
      })
    },
  }
}

/** Refetches everything cached about watchlists: details, members, links, invitations. */
export function useRefreshWatchlists() {
  const queryClient = useQueryClient()
  return () =>
    queryClient.invalidateQueries({
      predicate: ({ queryKey }) =>
        typeof queryKey[0] === 'string' &&
        (queryKey[0].startsWith('/api/v1/watchlists') ||
          // Joining by a link answers a waiting invitation too.
          queryKey[0].startsWith('/api/v1/invitations')),
    })
}

/** Refetches entries and watchlists (their status counts) after an entry changed. */
export function useRefreshEntries() {
  const queryClient = useQueryClient()
  return () =>
    queryClient.invalidateQueries({
      predicate: ({ queryKey }) =>
        typeof queryKey[0] === 'string' &&
        (queryKey[0].startsWith('/api/v1/titles') ||
          queryKey[0].startsWith('/api/v1/reminders') ||
          queryKey[0].startsWith('/api/v1/watchlists') ||
          // A watched movie is done in the plan of the day too.
          queryKey[0].startsWith('/api/v1/plan')),
    })
}
