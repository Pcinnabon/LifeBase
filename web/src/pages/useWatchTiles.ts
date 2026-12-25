import { useQueries } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  type TitleResponse,
  type WatchlistResponse,
  type ListTitlesParams,
  getListTitlesQueryOptions,
  useListWatchlists,
} from '@/api/generated'
import { isEpisodic } from '@/watchlist/entries/draft'
import { WATCHLISTS_PAGE } from '@/watchlist/limits'

export type Mode = 'now' | 'unrated'
export function params(list: WatchlistResponse, mode: Mode): ListTitlesParams {
  return mode === 'now'
    ? { watchlist_id: list.id, status: ['now'], sort: 'continue_watching' }
    : { watchlist_id: list.id, status: ['done'], not_rated_by_me: true }
}
export function candidates(lists: WatchlistResponse[], mode: Mode) {
  return lists.filter(
    (list) => list.title_counts[mode === 'now' ? 'now' : 'done'] > 0,
  )
}
export function useWatchTiles(lists: WatchlistResponse[]) {
  const watching = useQueries({
    queries: candidates(lists, 'now').map((list) =>
      getListTitlesQueryOptions({ ...params(list, 'now'), limit: 1 }),
    ),
  })
  // Each list returns its leading series, or the latest movie if no series is playing.
  const entries = watching
    .flatMap((q) => q.data?.items ?? [])
    .sort(
      (a, b) =>
        (b.status_changed_at ?? '').localeCompare(a.status_changed_at ?? '') ||
        b.created_at.localeCompare(a.created_at),
    )
  return {
    entry:
      entries.find((item) => isEpisodic(item.kind, item.tmdb_type)) ??
      entries[0],
    queries: watching,
  }
}

/** What to go on watching in all the member's watchlists. */
export function useWatching(enabled = true) {
  const query = useListWatchlists(WATCHLISTS_PAGE, { query: { enabled } })
  const lists = enabled ? (query.data?.items ?? []) : []
  const { entry, queries } = useWatchTiles(lists)
  return { lists, entry, queries: enabled ? [query, ...queries] : [] }
}

/** Where the member is in a series, or what a movie is: "Movie · 2025". */
export function usePlace() {
  const { t } = useTranslation()
  const { t: day } = useTranslation('today')
  return (entry: TitleResponse) =>
    entry.season !== null && entry.episode !== null
      ? day('episode', { season: entry.season, episode: entry.episode })
      : [t(`entries.kind.${entry.kind}`), entry.year]
          .filter((part) => part !== null)
          .join(' · ')
}
