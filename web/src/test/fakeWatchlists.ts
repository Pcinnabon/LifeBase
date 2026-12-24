import type {
  CreatedInviteResponse,
  InvitationResponse,
  InvitePreview,
  LabelResponse,
  MediaSearchResult,
  MemberResponse,
  PersonToInviteResponse,
  TitleResponse,
  WatchlistResponse,
} from '@/api/generated'
import { demoUser, json, type FakeRoutes } from './fakeApi'
import { fakeTitles } from './fakeTitles'

let nextId = 0

function newId(group: string): string {
  nextId += 1
  return `00000000-0000-4000-${group}-${String(nextId).padStart(12, '0')}`
}

/** A made-up watchlist; counts and members can be adjusted per test. */
export function demoWatchlist(
  name: string,
  changes: Partial<WatchlistResponse> = {},
): WatchlistResponse {
  return {
    id: newId('9000'),
    name,
    my_role: 'owner',
    member_count: 1,
    title_counts: { total: 0, want: 0, now: 0, pause: 0, done: 0 },
    recent_posters: [],
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...changes,
  }
}

/** A made-up member; the signed-in demo user unless changed. */
export function demoMember(
  changes: Partial<MemberResponse> = {},
): MemberResponse {
  const user = demoUser()
  return {
    user_id: user.id,
    display_name: user.display_name,
    username: user.username,
    default_avatar: null,
    avatar_url: null,
    role: 'owner',
    joined_at: '2026-01-01T00:00:00Z',
    ...changes,
  }
}

/** A name the fake refuses as over the owner's limit. */
export const OVER_LIMIT_NAME = 'One too many'

export interface FakeWatchlistData {
  /** The people of every watchlist (tests use one watchlist at a time). */
  members?: MemberResponse[]
  /** Invites by token, as the preview shows them; accepting adds the watchlist. */
  previews?: Record<string, InvitePreview>
  /** Links to LifeBase itself: the sender's username by token. */
  appLinks?: Record<string, string>
  /** Whom the owner may invite; those not known are found by the exact username. */
  people?: PersonToInviteResponse[]
  /** Invitations that wait for the signed-in user. */
  invitations?: InvitationResponse[]
  /** Entries and labels of the watchlists. */
  titles?: TitleResponse[]
  labels?: LabelResponse[]
  /** What the TMDB search finds. */
  media?: MediaSearchResult[]
}

function page<T>(items: T[]) {
  return { total: items.length, limit: 100, offset: 0, items }
}

/** A person the owner may invite. */
export function demoPerson(
  changes: Partial<PersonToInviteResponse> = {},
): PersonToInviteResponse {
  return {
    user_id: '00000000-0000-4000-8000-000000000003',
    display_name: 'Leo',
    username: 'leo_demo',
    default_avatar: null,
    avatar_url: null,
    is_known: true,
    is_member: false,
    invitation: null,
    ...changes,
  }
}

/** An invitation the signed-in user has not answered. */
export function demoInvitation(
  changes: Partial<InvitationResponse> = {},
): InvitationResponse {
  return {
    id: '00000000-0000-4000-c000-0000000000aa',
    watchlist_id: '00000000-0000-4000-9000-0000000000bb',
    watchlist_name: 'Movie night',
    member_count: 2,
    inviter: {
      display_name: 'Demo Friend',
      username: 'demo_friend',
      default_avatar: null,
      avatar_url: null,
    },
    created_at: '2026-01-01T00:00:00Z',
    expires_at: '2026-01-08T00:00:00Z',
    ...changes,
  }
}

/** An in-memory backend for the watchlist, member and invite endpoints. */
export function fakeWatchlists(
  initial: WatchlistResponse[],
  data: FakeWatchlistData = {},
): FakeRoutes {
  const watchlists = [...initial]
  let members = [...(data.members ?? [demoMember()])]
  const invites: CreatedInviteResponse[] = []
  const previews = data.previews ?? {}
  let people = [...(data.people ?? [])]
  let invitations = [...(data.invitations ?? [])]
  const titles = fakeTitles(
    [...(data.titles ?? [])],
    [...(data.labels ?? [])],
    data.media,
  )

  return ({ method, path, body }) => {
    const entries = titles({ method, path, body })
    if (entries) {
      return entries
    }
    const url = new URL(path, 'http://site')
    const answered =
      /^\/api\/v1\/invitations(?:\/([^/]+)\/(accept|decline))?$/.exec(
        url.pathname,
      )
    if (answered) {
      const [, invitationId, answer] = answered
      if (!answer) {
        return json(200, {
          ...page(invitations),
          items: invitations.slice(0, Number(url.searchParams.get('limit'))),
        })
      }
      const invitation = invitations.find(({ id }) => id === invitationId)
      if (!invitation) {
        return json(404, { error: { code: 'invitation_not_found' } })
      }
      invitations = invitations.filter((item) => item !== invitation)
      if (answer === 'decline') return new Response(null, { status: 204 })
      const joined = demoWatchlist(invitation.watchlist_name, {
        id: invitation.watchlist_id,
        my_role: 'member',
        member_count: invitation.member_count + 1,
      })
      watchlists.push(joined)
      return json(200, joined)
    }
    const sent = /^\/api\/v1\/invites\/([^/]+)\/sender$/.exec(url.pathname)
    if (sent) {
      const [, token] = sent
      const app = data.appLinks?.[token]
      if (app) return json(200, { username: app, kind: 'app' })
      return token in previews
        ? json(200, {
            username: previews[token].inviter?.username ?? 'demo_friend',
            kind: 'watchlist',
          })
        : json(404, { error: { code: 'invite_not_found' } })
    }
    const invite = /^\/api\/v1\/invites\/([^/]+)(\/accept)?$/.exec(url.pathname)
    if (invite) {
      const preview = previews[invite[1]]
      if (!preview) {
        return json(404, { error: { code: 'invite_not_found' } })
      }
      if (!invite[2]) {
        return json(200, preview)
      }
      const joined = demoWatchlist(preview.watchlist_name, {
        id: preview.watchlist_id,
        my_role: 'member',
        member_count: preview.member_count + 1,
      })
      watchlists.push(joined)
      return json(200, joined)
    }
    const match =
      /^\/api\/v1\/watchlists(?:\/([^/]+))?(?:\/(members|invites|owner|people-to-invite|invitations))?(?:\/([^/]+))?$/.exec(
        url.pathname,
      )
    if (!match) {
      return undefined
    }
    const [, id, part, partId] = match
    if (!id) {
      if (method === 'POST') {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a WatchlistCreate
        const { name } = body as { name: string }
        if (name === OVER_LIMIT_NAME) {
          return json(409, { error: { code: 'watchlist_limit_reached' } })
        }
        const watchlist = demoWatchlist(name)
        watchlists.push(watchlist)
        return json(201, watchlist)
      }
      return json(200, page(watchlists))
    }
    const index = watchlists.findIndex((watchlist) => watchlist.id === id)
    if (index < 0) {
      return json(404, { error: { code: 'watchlist_not_found' } })
    }
    const watchlist = watchlists[index]
    if (part === 'members') {
      if (method === 'DELETE') {
        if (partId === demoUser().id) {
          watchlists.splice(index, 1)
        } else {
          members = members.filter((member) => member.user_id !== partId)
          watchlists[index] = { ...watchlist, member_count: members.length }
        }
        return new Response(null, { status: 204 })
      }
      return json(200, page(members))
    }
    if (part === 'owner') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends an OwnerTransfer
      const { user_id } = body as { user_id: string }
      members = members.map((member) => ({
        ...member,
        role: member.user_id === user_id ? 'owner' : 'member',
      }))
      watchlists[index] = { ...watchlist, my_role: 'member' }
      return json(200, watchlists[index])
    }
    if (part === 'people-to-invite') {
      if (!partId) {
        return json(
          200,
          page(
            people.filter(
              (person) =>
                !person.is_member && (person.is_known || person.invitation),
            ),
          ),
        )
      }
      const username = url.searchParams.get('username')
      const person = people.find((item) => item.username === username)
      return person
        ? json(200, person)
        : json(404, { error: { code: 'person_not_found' } })
    }
    if (part === 'invitations') {
      const change = (
        chosen: (person: PersonToInviteResponse) => boolean,
        invitation: PersonToInviteResponse['invitation'],
      ) => {
        people = people.map((person) =>
          chosen(person) ? { ...person, invitation } : person,
        )
      }
      if (method === 'DELETE') {
        change((person) => person.invitation?.id === partId, null)
        return new Response(null, { status: 204 })
      }
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends an InvitationCreate
      const { user_id } = body as { user_id: string }
      const created = {
        id: newId('c000'),
        created_at: '2026-01-01T00:00:00Z',
        expires_at: '2026-01-08T00:00:00Z',
      }
      change((person) => person.user_id === user_id, created)
      return json(201, created)
    }
    if (part === 'invites') {
      if (method === 'POST') {
        const token = `token${invites.length + 1}`
        const created = {
          id: newId('b000'),
          created_at: '2026-01-01T00:00:00Z',
          expires_at: '2026-01-08T00:00:00Z',
          token,
          url: `http://localhost:3000/invite/${token}`,
        }
        invites.unshift(created)
        return json(201, created)
      }
      if (method === 'DELETE') {
        invites.splice(
          invites.findIndex((item) => item.id === partId),
          1,
        )
        return new Response(null, { status: 204 })
      }
      return json(
        200,
        page(
          invites.map(({ id: inviteId, created_at, expires_at }) => ({
            id: inviteId,
            created_at,
            expires_at,
          })),
        ),
      )
    }
    if (method === 'PATCH') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a WatchlistUpdate
      const { name } = body as { name: string }
      watchlists[index] = { ...watchlist, name }
      return json(200, watchlists[index])
    }
    if (method === 'DELETE') {
      watchlists.splice(index, 1)
      return new Response(null, { status: 204 })
    }
    return json(200, watchlist)
  }
}
