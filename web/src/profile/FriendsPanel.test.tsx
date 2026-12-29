import { onlineManager } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UserResponse } from '@/api/generated'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import {
  fakeFriend,
  fakeFriends,
  noFriends,
  type FakeFriends,
} from '@/test/fakeFriends'
import { renderRoute } from '@/test/render'

afterEach(() => {
  onlineManager.setOnline(true)
  vi.unstubAllGlobals()
})

function open(
  path: string,
  changes: Partial<FakeFriends>,
  user: Partial<UserResponse> = { enabled_sections: [] },
  first: FakeRoutes = () => undefined,
) {
  const data = noFriends(changes)
  const friends = fakeFriends(data)
  const calls = fakeApi(demoUser(user), (call) => first(call) ?? friends(call))
  return { data, calls, events: userEvent.setup(), ...renderRoute(path) }
}

const names = (people: { display_name: string }[]) =>
  people.map((one) => one.display_name)
const button = (name: string | RegExp) => screen.findByRole('button', { name })

describe('friends in the profile', () => {
  it('answers requests and removes a friend after a question', async () => {
    const { data, events } = open('/profile/friends', {
      friends: [fakeFriend('Kate')],
      received: [fakeFriend('Ann'), fakeFriend('Bob')],
    })
    await events.click(await button('Accept the request: Ann'))
    expect(await screen.findByText('You’re friends now')).toBeInTheDocument()
    await events.click(await button('Decline the request: Bob'))
    expect(await screen.findByText('Request declined')).toBeInTheDocument()
    expect(data.received).toEqual([])
    expect(names(data.friends)).toEqual(['Kate', 'Ann'])
    await events.click(await button('Remove from friends: Kate'))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Kate, @kate.')
    await events.click(within(dialog).getByRole('button', { name: 'Remove' }))
    expect(await screen.findByText('No longer friends')).toBeInTheDocument()
    expect(names(data.friends)).toEqual(['Ann'])
  })

  it('finds a person by the whole username and asks them', async () => {
    const { data, calls, events } = open('/profile/friends', {
      strangers: [fakeFriend('Mike')],
      received: [fakeFriend('Ann')],
    })
    await events.click(await button('Add a friend'))
    const field = await screen.findByLabelText(/Username/)
    await events.type(field, 'nobody{Enter}')
    expect(
      await screen.findByText(/^Nobody has this username/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Invite to LifeBase' }),
    ).toHaveAttribute('href', '/profile/invite')
    await events.clear(field)
    await events.type(field, '@Mike{Enter}')
    await events.click(await button('Add as a friend: Mike'))
    expect(await button('Take the request back: Mike')).toBeInTheDocument()
    // Said once: in the sheet, not under the title of the block behind it.
    expect(screen.getAllByText('Waiting')).toHaveLength(1)
    expect(names(data.sent)).toEqual(['Mike'])
    // Somebody who has asked already is answered at the same place.
    await events.clear(field)
    await events.type(field, 'ann{Enter}')
    expect(
      await screen.findByText('This person has already asked you.'),
    ).toBeInTheDocument()
    const searches = () =>
      calls.filter(({ path }) => path.includes('/search?')).length
    expect(searches()).toBe(3)
    // Neither the own username nor an impossible one is worth a search.
    await events.clear(field)
    await events.type(field, 'demo_user{Enter}')
    expect(
      await screen.findByText('This is your own username.'),
    ).toBeInTheDocument()
    await events.clear(field)
    await events.type(field, 'a!{Enter}')
    expect(
      await screen.findByText(/^Nobody has this username/),
    ).toBeInTheDocument()
    expect(searches()).toBe(3)
  })

  it('believes the search when the lists are older', async () => {
    const { data, events } = open('/profile/friends', {
      known: [fakeFriend('Kate')],
    })
    await events.click(await button('Add a friend'))
    const field = await screen.findByLabelText(/Username/)
    // Asks while the sheet is open.
    data.received.push(fakeFriend('Ann'))
    await events.type(field, 'ann{Enter}')
    await events.click(await button('Accept the request: Ann'))
    expect(await screen.findByText('Already friends')).toBeInTheDocument()
    expect(names(data.friends)).toEqual(['Ann'])
  })

  it('leaves only the answer of the search under the field', async () => {
    const { events } = open('/profile/friends', { known: [fakeFriend('Kate')] })
    await events.click(await button('Add a friend'))
    const field = await screen.findByLabelText(/Username/)
    const known = () => screen.queryByText('People you know')
    expect(known()).toBeInTheDocument()
    await events.type(field, 'demo_user{Enter}')
    expect(known()).not.toBeInTheDocument()
    expect(field).toHaveFocus()
    await events.clear(field)
    expect(known()).toBeInTheDocument()
  })

  it('closes the keyboard of a phone after a search', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(pointer: coarse)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    const { events } = open('/profile/friends', { known: [fakeFriend('Kate')] })
    await events.click(await button('Add a friend'))
    const field = await screen.findByLabelText(/Username/)
    await events.type(field, 'kate{Enter}')
    expect(await button('Add as a friend: Kate')).toBeInTheDocument()
    expect(field).not.toHaveFocus()
  })

  it('starts empty and offers the people the member knows', async () => {
    const { data, events } = open('/profile/friends', {
      known: [fakeFriend('Kate'), fakeFriend('Leo')],
    })
    expect(await screen.findByText('No friends yet')).toBeInTheDocument()
    await events.click(await button('Add a friend'))
    await events.click(await button('Add as a friend: Kate'))
    // Asked right here, so she stays in the list and can be taken back.
    await events.click(await button('Take the request back: Kate'))
    expect(await button('Add as a friend: Kate')).toBeInTheDocument()
    expect(names(data.sent)).toEqual([])
  })

  it('says why a person was not added', async () => {
    const { events } = open(
      '/profile/friends',
      { known: [fakeFriend('Kate')] },
      undefined,
      ({ method }) =>
        method === 'PUT'
          ? json(409, { error: { code: 'friend_limit_reached' } })
          : undefined,
    )
    await events.click(await button('Add a friend'))
    await events.click(await button('Add as a friend: Kate'))
    expect(
      await screen.findByText(/as many friends and requests as allowed/),
    ).toBeInTheDocument()
  })

  it('shows a request that was taken back meanwhile as gone', async () => {
    const { data, events } = open(
      '/profile/friends',
      { friends: [fakeFriend('Kate')], received: [fakeFriend('Ann')] },
      undefined,
      ({ method }) => {
        if (method !== 'PUT') return undefined
        data.received = []
        return json(404, { error: { code: 'person_not_found' } })
      },
    )
    await events.click(await button('Accept the request: Ann'))
    await waitFor(() =>
      expect(screen.queryByText('Friend requests')).not.toBeInTheDocument(),
    )
  })

  it('says that friends did not load and tries again', async () => {
    let broken = true
    const { events } = open(
      '/profile/friends',
      { friends: [fakeFriend('Kate')] },
      undefined,
      ({ path }) =>
        broken && path === '/api/v1/friends'
          ? json(500, { error: { code: 'internal_error' } })
          : undefined,
    )
    expect(await screen.findByText('Couldn’t load friends')).toBeInTheDocument()
    broken = false
    await events.click(await button('Try again'))
    expect(await screen.findByText('Kate')).toBeInTheDocument()
  })

  it('counts the requests in the menu of the profile', async () => {
    open('/profile', { received: [fakeFriend('Ann'), fakeFriend('Bob')] })
    expect(
      await screen.findByRole('link', { name: /Friends.*2 requests/ }),
    ).toHaveAttribute('href', '/profile/friends')
  })
})

describe('friend requests on Today', () => {
  const workouts = { enabled_sections: ['workouts' as const] }

  it('lead to the page of friends while there are several', async () => {
    const { data, events } = open(
      '/',
      { received: ['Ann', 'Bob'].map((name) => fakeFriend(name)) },
      workouts,
    )
    const row = await screen.findByRole('link', {
      name: /^You have friend requests/,
    })
    expect(screen.queryByText('Ann')).not.toBeInTheDocument()
    await events.click(row)
    await events.click(await button('Accept the request: Ann'))
    await waitFor(() => expect(names(data.friends)).toEqual(['Ann']))
  })

  it('are answered there when there is one', async () => {
    const { data, events } = open(
      '/',
      { received: [fakeFriend('Ann')] },
      workouts,
    )
    expect(await screen.findByText('Wants to be friends')).toBeInTheDocument()
    expect(screen.queryByText('Friend requests')).not.toBeInTheDocument()
    await events.click(await button('Decline the request: Ann'))
    expect(await screen.findByText('Request declined')).toBeInTheDocument()
    expect(screen.queryByText('Wants to be friends')).not.toBeInTheDocument()
    expect(data.received).toEqual([])
    expect(data.friends).toEqual([])
  })

  it('are there without any section and leave with the network', async () => {
    const { events, data } = open('/', { received: [fakeFriend('Ann')] })
    const accept = await button('Accept the request: Ann')
    onlineManager.setOnline(false)
    await waitFor(() => expect(accept).not.toBeInTheDocument())
    onlineManager.setOnline(true)
    await events.click(await button('Accept the request: Ann'))
    await waitFor(() => expect(names(data.friends)).toEqual(['Ann']))
  })
})
