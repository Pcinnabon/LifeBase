/**
 * The last loaded server data kept on the device, so the app shows it without a
 * network (offline reading). It is the TanStack Query cache saved to IndexedDB in the
 * app itself: the service worker never stores API answers.
 *
 * IndexedDB rather than localStorage: a large watchlist does not fit localStorage's few
 * megabytes, and localStorage blocks the page while it writes.
 *
 * The saved data is personal, so it is erased when the member signs out (also in other
 * tabs) or when the session ends (`forgetSavedData`), with the workout changes waiting
 * to be sent (`src/workouts/outbox.ts`).
 */
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import type { Query, QueryClient } from '@tanstack/react-query'
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client'
import { del, get, set } from 'idb-keyval'
import { clearFeedbackDraft } from '@/profile/feedbackDraft'
import { clearSetupDraft } from '@/profile/setupDraft'
import { clearTicks } from '@/storage/ticks'
import { clearOutbox } from '@/workouts/outbox'
import {
  getCheckUsernameAvailabilityQueryKey,
  getSearchMediaQueryKey,
} from './generated'

/** The IndexedDB entry that holds the saved cache. */
export const SAVED_DATA_KEY = 'lifebase:query-cache'

/** Saved data older than this is not shown (two weeks without opening the app). Queries
 * stay in memory as long, so the pages visited earlier are saved too. It must stay below
 * the browser timer limit (about 24.8 days): a longer memory time overflows the timer,
 * which then removes restored data at once. */
export const SAVED_DATA_MAX_AGE = 14 * 24 * 60 * 60 * 1000

/** The longest delay setTimeout accepts. */
export const MAX_TIMER_DELAY = 2 ** 31 - 1

/** How often the cache is written at most while it changes. */
const SAVE_INTERVAL = 1000

const SIGNED_OUT_CHANNEL = 'lifebase-session'
const SIGNED_OUT_MESSAGE = 'signed-out'

/** Answers not worth keeping offline: TMDB search results, nickname checks, invite links
 * and whom to invite (that works only online). */
function isNotSaved(path: string): boolean {
  return (
    path === getSearchMediaQueryKey()[0] ||
    path === getCheckUsernameAvailabilityQueryKey()[0] ||
    path.startsWith('/api/v1/invites/') ||
    path.startsWith('/api/v1/app-invites') ||
    path.endsWith('/invites') ||
    path.endsWith('/people-to-invite')
  )
}

/** Whether a query is saved on the device: a loaded API answer, apart from a few. One
 * whose last refresh failed (the server or the network is down) keeps its loaded data,
 * so a failed refresh never erases what the member can read offline. */
export function shouldSaveQuery(query: Query): boolean {
  const [path] = query.queryKey
  return (
    query.state.data !== undefined &&
    typeof path === 'string' &&
    path.startsWith('/api/') &&
    !isNotSaved(path)
  )
}

let dropped = false

/** Where the saved cache lives: one IndexedDB entry holding the cache as JSON text. */
export const savedDataStorage = {
  getItem: (key: string) => get<string>(key),
  setItem: (key: string, value: string) =>
    dropped ? Promise.resolve() : set(key, value),
  removeItem: (key: string) => del(key),
}

export function persistOptions(): Omit<
  PersistQueryClientOptions,
  'queryClient'
> {
  return {
    persister: createAsyncStoragePersister({
      storage: savedDataStorage,
      key: SAVED_DATA_KEY,
      throttleTime: SAVE_INTERVAL,
    }),
    maxAge: SAVED_DATA_MAX_AGE,
    // A new build with a changed API client starts with an empty cache: data saved in
    // an older shape could break a page before it is loaded again.
    buster: API_CLIENT_HASH,
    dehydrateOptions: { shouldDehydrateQuery: shouldSaveQuery },
  }
}

/** The program editor kept unsaved drafts here until December 2026. */
const OLD_DRAFTS = 'lifebase:program-draft'

function removeOldDrafts(): void {
  try {
    const { localStorage } = globalThis
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(OLD_DRAFTS)) localStorage.removeItem(key)
    }
  } catch {
    // No access to the storage: nothing was kept.
  }
}

/** Erases the personal data kept on this device: the saved cache, the unfinished first
 * run, a feedback message not sent yet, workout changes and
 * shopping ticks not sent yet and drafts of an earlier version. Never fails: a
 * browser without IndexedDB has nothing saved. */
export async function forgetSavedData(): Promise<void> {
  removeOldDrafts()
  clearSetupDraft()
  clearFeedbackDraft()
  clearTicks()
  await clearOutbox()
  try {
    await del(SAVED_DATA_KEY)
  } catch {
    // No IndexedDB (switched off, or a very old browser): nothing was saved.
  }
}

/** Before a broken page is loaded again: forgets the saved server data, which may have
 * broken it, and saves none until then. The changes waiting in the outbox stay. */
export async function dropSavedQueries(): Promise<void> {
  dropped = true
  try {
    await del(SAVED_DATA_KEY)
  } catch {
    // No IndexedDB: nothing was saved.
  }
}

/** For tests: as after the page was loaded again. */
export function resetSavedQueries(): void {
  dropped = false
}

function openChannel(): BroadcastChannel | null {
  return typeof BroadcastChannel === 'undefined'
    ? null
    : new BroadcastChannel(SIGNED_OUT_CHANNEL)
}

/** Tells the other tabs of the app that the member signed out. */
export function announceSignOut(): void {
  const channel = openChannel()
  channel?.postMessage(SIGNED_OUT_MESSAGE)
  channel?.close()
}

/**
 * Lets this tab follow a sign-out in another tab: it drops its copy of the data (which
 * it would otherwise save again), so the session gate asks the server and opens the
 * welcome screen. Returns the function that stops listening.
 */
export function followSignOutElsewhere(queryClient: QueryClient): () => void {
  const channel = openChannel()
  if (!channel) return () => undefined
  channel.onmessage = (event: MessageEvent) => {
    if (event.data === SIGNED_OUT_MESSAGE) {
      queryClient.clear()
    }
  }
  return () => channel.close()
}
