import {
  onlineManager,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { checkServer } from './connection'

/** Refetches everything cached whose address starts with one of these; the promise ends
 * once the pages on the screen have the new data. */
export function useRefresh(prefixes: readonly string[]) {
  const queryClient = useQueryClient()
  return () =>
    queryClient.invalidateQueries({
      predicate: ({ queryKey: [address] }) =>
        typeof address === 'string' &&
        prefixes.some((prefix) => address.startsWith(prefix)),
    })
}

const refreshed = new Set<() => void>()

/** Calls back after the member has refreshed the page by hand (`refreshAll`): a page that
 * keeps something of its own on the screen lets it go. Returns how to stop. */
export function onRefreshAll(listener: () => void): () => void {
  refreshed.add(listener)
  return () => void refreshed.delete(listener)
}

/** Asks for everything on the screen again; the rest is asked for when it is opened. Ends
 * once the answers are in and says whether all that was shown is fresh now. Without a
 * network it ends at once: the top bar says so (NetworkStrip), and the queries wait. */
export async function refreshAll(queryClient: QueryClient): Promise<boolean> {
  // The network may be back already.
  if (!onlineManager.isOnline()) await checkServer()
  if (!onlineManager.isOnline()) return true
  let stop = () => {}
  const offline = new Promise<void>((resolve) => {
    stop = onlineManager.subscribe((online) => {
      if (!online) resolve()
    })
  })
  await Promise.race([queryClient.invalidateQueries(), offline])
  stop()
  if (onlineManager.isOnline()) refreshed.forEach((listener) => listener())
  return !queryClient
    .getQueryCache()
    .findAll({ type: 'active' })
    .some(({ state }) => state.status === 'error' && state.data !== undefined)
}
