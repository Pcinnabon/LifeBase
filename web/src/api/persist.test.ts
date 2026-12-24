import { QueryClient, type QueryKey } from '@tanstack/react-query'
import {
  persistQueryClientRestore,
  persistQueryClientSave,
} from '@tanstack/react-query-persist-client'
import { IDBKeyRange, indexedDB } from 'fake-indexeddb'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoUser } from '@/test/fakeApi'
import {
  getGetCurrentUserQueryKey,
  getGetWorkoutsTodayQueryKey,
  getListAppInvitesQueryKey,
  getListInvitedPeopleQueryKey,
  getListPeopleToInviteQueryKey,
  getListWatchlistInvitesQueryKey,
  getPreviewInviteQueryKey,
  getSearchMediaQueryKey,
  getCheckUsernameAvailabilityQueryKey,
} from './generated'
import {
  announceSignOut,
  followSignOutElsewhere,
  forgetSavedData,
  persistOptions,
  savedDataStorage,
  SAVED_DATA_KEY,
  shouldSaveQuery,
} from './persist'

// IndexedDB for jsdom, so the saved cache is written and read for real.
vi.stubGlobal('indexedDB', indexedDB)
vi.stubGlobal('IDBKeyRange', IDBKeyRange)

function clientWith(entries: [readonly unknown[], unknown][]): QueryClient {
  const client = new QueryClient()
  for (const [key, data] of entries) client.setQueryData(key, data)
  return client
}

function saveOptions(queryClient: QueryClient) {
  return { ...persistOptions(), queryClient }
}

afterEach(async () => {
  await savedDataStorage.removeItem(SAVED_DATA_KEY)
})

describe('shouldSaveQuery', () => {
  const query = (key: readonly unknown[]) => {
    const client = clientWith([[key, { any: 'data' }]])
    const found = client.getQueryCache().find({ queryKey: key })
    if (!found) throw new Error('query missing')
    return found
  }

  it('saves loaded API answers', () => {
    expect(shouldSaveQuery(query(getGetCurrentUserQueryKey()))).toBe(true)
    expect(shouldSaveQuery(query(getGetWorkoutsTodayQueryKey()))).toBe(true)
  })

  it('skips search results, nickname checks, invites and non-API queries', () => {
    expect(
      shouldSaveQuery(query(getSearchMediaQueryKey({ q: 'matrix' }))),
    ).toBe(false)
    expect(
      shouldSaveQuery(
        query(getCheckUsernameAvailabilityQueryKey({ username: 'someone' })),
      ),
    ).toBe(false)
    expect(shouldSaveQuery(query(getPreviewInviteQueryKey('token')))).toBe(
      false,
    )
    for (const key of [
      getListWatchlistInvitesQueryKey('list-id'),
      getListPeopleToInviteQueryKey('list-id'),
      getListAppInvitesQueryKey(),
      getListInvitedPeopleQueryKey(),
    ]) {
      expect(shouldSaveQuery(query(key)), key[0]).toBe(false)
    }
    expect(shouldSaveQuery(query(['local-only']))).toBe(false)
  })

  it('keeps the loaded data when the last refresh failed', () => {
    const failed = query(getGetWorkoutsTodayQueryKey())
    failed.setState({ status: 'error', error: new Error('Bad Gateway') })
    expect(shouldSaveQuery(failed)).toBe(true)
  })

  it('skips queries that have not loaded', () => {
    const client = new QueryClient()
    const queryKey: QueryKey = getGetWorkoutsTodayQueryKey()
    const pending = client.getQueryCache().build(client, { queryKey })
    expect(shouldSaveQuery(pending)).toBe(false)
  })
})

describe('saved data', () => {
  it('is restored in a new app start and erased by forgetSavedData', async () => {
    const user = demoUser()
    await persistQueryClientSave(
      saveOptions(
        clientWith([
          [getGetCurrentUserQueryKey(), user],
          [getSearchMediaQueryKey({ q: 'matrix' }), { results: [] }],
        ]),
      ),
    )

    const restored = new QueryClient()
    await persistQueryClientRestore(saveOptions(restored))
    expect(restored.getQueryData(getGetCurrentUserQueryKey())).toEqual(user)
    expect(
      restored.getQueryData(getSearchMediaQueryKey({ q: 'matrix' })),
    ).toBeUndefined()

    const draft = `lifebase:program-draft:${user.id}:new`
    localStorage.setItem(draft, '{}')
    localStorage.setItem('lifebase:theme', 'dark')
    await forgetSavedData()

    expect(await savedDataStorage.getItem(SAVED_DATA_KEY)).toBeUndefined()
    const afterSignOut = new QueryClient()
    await persistQueryClientRestore(saveOptions(afterSignOut))
    expect(
      afterSignOut.getQueryData(getGetCurrentUserQueryKey()),
    ).toBeUndefined()
    // Program drafts are personal; device settings such as the theme stay.
    expect(localStorage.getItem(draft)).toBeNull()
    expect(localStorage.getItem('lifebase:theme')).toBe('dark')
  })

  it('is not restored by a build with another API client', async () => {
    await persistQueryClientSave(
      saveOptions(clientWith([[getGetCurrentUserQueryKey(), demoUser()]])),
    )
    const restored = new QueryClient()
    await persistQueryClientRestore({
      ...saveOptions(restored),
      buster: 'another-build',
    })
    expect(restored.getQueryData(getGetCurrentUserQueryKey())).toBeUndefined()
  })
})

describe('sign-out in another tab', () => {
  it('drops this tab’s copy of the data', async () => {
    const client = clientWith([[getGetCurrentUserQueryKey(), demoUser()]])
    const stop = followSignOutElsewhere(client)
    announceSignOut()
    await vi.waitFor(() => {
      expect(client.getQueryData(getGetCurrentUserQueryKey())).toBeUndefined()
    })
    stop()
  })

  it('ignores other messages', async () => {
    const client = clientWith([[getGetCurrentUserQueryKey(), demoUser()]])
    const stop = followSignOutElsewhere(client)
    const channel = new BroadcastChannel('lifebase-session')
    channel.postMessage('something-else')
    channel.close()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(client.getQueryData(getGetCurrentUserQueryKey())).toBeDefined()
    stop()
  })
})
