import { onlineManager } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import { onTestFinished, vi } from 'vitest'
import type { UserResponse, WatchlistResponse } from '@/api/generated'
import { demoUser, fakeApi, type ApiCall, type FakeRoutes } from './fakeApi'
import {
  demoMember,
  fakeWatchlists,
  type FakeWatchlistData,
} from './fakeWatchlists'
import { renderRoute } from './render'

/** Another member of a shared watchlist. */
export const demoFriend = demoMember({
  user_id: '00000000-0000-4000-8000-000000000002',
  display_name: 'Demo Friend',
  username: 'demo_friend',
  role: 'member',
  joined_at: '2026-01-02T00:00:00Z',
})

/** Opens the website in the Watchlists section with a fake backend behind it, on a phone
 * unless the screen is `wide`. */
export function openWatchlist(
  path: string,
  watchlists: WatchlistResponse[],
  {
    user,
    before,
    wide = false,
    ...data
  }: FakeWatchlistData & {
    user?: Partial<UserResponse>
    /** Answers before the fake backend does, for example with an error. */
    before?: FakeRoutes
    /** A computer: the card of a title stands beside the list. */
    wide?: boolean
  } = {},
) {
  const routes = fakeWatchlists(watchlists, data)
  const calls = fakeApi(
    demoUser(user),
    (call) => before?.(call) ?? routes(call),
  )
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: wide && query.includes('min-width'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  onTestFinished(() => {
    onlineManager.setOnline(true)
    vi.unstubAllGlobals()
  })
  return { calls, events: userEvent.setup(), ...renderRoute(path) }
}

/** What was sent, in order: the bodies of the requests of a kind. */
export function bodies(
  calls: ApiCall[],
  method: string,
  path: RegExp,
): unknown[] {
  return calls
    .filter((call) => call.method === method && path.test(call.path))
    .map((call) => call.body)
}

/** Titles in the grid, in order. */
export function shownTitles(): string[] {
  return [...document.querySelectorAll('.film-tile a > b')].map(
    (name) => name.textContent,
  )
}
