import {
  FriendState,
  useListFriends,
  type FriendPerson,
  type FriendsResponse,
} from '@/api/generated'
import { useRefresh } from '@/api/refresh'
import { useOnline } from '@/pwa/online'

/** The page where friends are added and removed; every section leads here. */
export const FRIENDS = '/profile/friends'

const NOBODY: FriendsResponse = {
  friends: [],
  received: [],
  sent: [],
  known: [],
}

/** Whom the member can hand something to, in any section. */
export function useFriends(): { friends: FriendPerson[]; isLoading: boolean } {
  const { data, isLoading } = useListFriends()
  return { friends: (data ?? NOBODY).friends, isLoading }
}

/** Who asks to be friends. Without a network nobody can be answered, so nobody is shown. */
export function useFriendRequests() {
  const online = useOnline()
  const { data, isLoading } = useListFriends()
  return { requests: online ? (data ?? NOBODY).received : [], isLoading }
}

/** What there is between the member and a person now, as the lists say. */
export function stateOf(people: FriendsResponse, id: string): FriendState {
  const has = (list: FriendPerson[]) => list.some((one) => one.id === id)
  if (has(people.friends)) return FriendState.friend
  if (has(people.received)) return FriendState.received
  return has(people.sent) ? FriendState.sent : FriendState.none
}

/** After a change: a section that hands something to friends adds its address here, and the
 * people to invite to a watchlist change with the friends. Errands of a friend who is
 * gone return to whoever gave them. */
export function useRefreshFriends() {
  return useRefresh([
    '/api/v1/friends',
    '/api/v1/watchlists',
    '/api/v1/personal',
  ])
}
