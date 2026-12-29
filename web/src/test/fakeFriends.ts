import type {
  FriendPerson,
  FriendsResponse,
  FriendState,
} from '@/api/generated'
import { json, type FakeRoutes } from './fakeApi'

let ids = 0

export function fakeFriend(
  name: string,
  changes: Partial<FriendPerson> = {},
): FriendPerson {
  ids += 1
  return {
    id: `00000000-0000-4000-a000-${String(ids).padStart(12, '0')}`,
    display_name: name,
    username: name.toLowerCase(),
    default_avatar: null,
    avatar_url: null,
    ...changes,
  }
}

export interface FakeFriends extends FriendsResponse {
  /** Found by the username only. */
  strangers: FriendPerson[]
}

export function noFriends(changes: Partial<FakeFriends> = {}): FakeFriends {
  return {
    friends: [],
    received: [],
    sent: [],
    known: [],
    strangers: [],
    ...changes,
  }
}

const STATES = {
  friends: 'friend',
  received: 'received',
  sent: 'sent',
  known: 'none',
  strangers: 'none',
} as const satisfies Record<keyof FakeFriends, FriendState>

const LISTS = [
  'friends',
  'received',
  'sent',
  'known',
  'strangers',
] as const satisfies (keyof FakeFriends)[]

/** Friends in memory, as the API answers. `data` changes with every request. */
export function fakeFriends(data: FakeFriends = noFriends()): FakeRoutes {
  const find = (is: (person: FriendPerson) => boolean) => {
    for (const list of LISTS) {
      const person = data[list].find(is)
      if (person) return { list, person }
    }
    return undefined
  }
  const nobody = () => json(404, { error: { code: 'person_not_found' } })

  return ({ method, path }) => {
    const url = new URL(path, 'http://site')
    const [, id] = /^\/api\/v1\/friends(?:\/(.+))?$/.exec(url.pathname) ?? [
      null,
      null,
    ]
    if (id === null) return undefined
    if (!id) {
      const { friends, received, sent, known } = data
      return json(200, { friends, received, sent, known })
    }
    const username = url.searchParams.get('username')
    const found = find((one) =>
      id === 'search' ? one.username === username : one.id === id,
    )
    if (!found) return nobody()
    const { list, person } = found
    if (method === 'GET') return json(200, { person, state: STATES[list] })
    const next =
      method === 'DELETE'
        ? 'strangers'
        : list === 'received'
          ? 'friends'
          : list === 'known' || list === 'strangers'
            ? 'sent'
            : list
    data[list] = data[list].filter((one) => one !== person)
    data[next] = [...data[next], person]
    return method === 'DELETE'
      ? new Response(null, { status: 204 })
      : json(200, { person, state: STATES[next] })
  }
}
