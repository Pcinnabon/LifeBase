import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { demoUser, json } from '@/test/fakeApi'
import { demoMember, demoWatchlist } from '@/test/fakeWatchlists'
import { bodies, demoFriend, openWatchlist } from '@/test/openWatchlist'

const mine = demoWatchlist('Movie night', { member_count: 2 })
const theirs = demoWatchlist('Anime club', {
  my_role: 'member',
  member_count: 2,
})
const address = (list: typeof mine) => `/watchlist/${list.id}/settings`
const both = [demoMember(), demoFriend]
const LISTS = /\/watchlists\//

async function openMine(options: Parameters<typeof openWatchlist>[2] = {}) {
  const page = openWatchlist(address(mine), [mine, theirs], {
    members: both,
    ...options,
  })
  await screen.findByText('@demo_friend')
  return page
}

/** The question over the page, once it is there. */
const question = async () => within(await screen.findByRole('alertdialog'))

describe('the settings of a watchlist', () => {
  it('shows the members by name and nickname, never the email', async () => {
    await openMine()
    const members = screen.getByRole('region', { name: 'Members · 2' })
    expect(members).toHaveTextContent('You@demo_userOwner')
    expect(members).toHaveTextContent('Demo Friend@demo_friend')
    expect(members).not.toHaveTextContent('@example')
  })

  it('renames the list with the tick, which waits for a name', async () => {
    const { calls, events } = await openMine()
    const field = screen.getByLabelText('Name')
    expect(field).toHaveValue('Movie night')
    expect(
      screen.queryByRole('button', { name: 'Save' }),
    ).not.toBeInTheDocument()
    await events.clear(field)
    expect(screen.getByText('Enter a name')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await events.type(field, 'Film club')
    await events.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Save' }),
      ).not.toBeInTheDocument(),
    )
    expect(bodies(calls, 'PATCH', LISTS)).toEqual([{ name: 'Film club' }])
    expect(field).toHaveValue('Film club')
  })

  it('asks about a new name that was not saved', async () => {
    const { calls, events, router } = await openMine()
    await events.type(screen.getByLabelText('Name'), ' 2')
    await events.click(screen.getByRole('link', { name: 'Back' }))
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByText('The new name is Movie night 2.')).toBeVisible()
    await events.click(dialog.getByRole('button', { name: 'Don’t save' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/watchlist/${mine.id}`),
    )
    expect(bodies(calls, 'PATCH', LISTS)).toEqual([])
  })

  it('lets the owner remove a member', async () => {
    const { calls, events } = await openMine()
    await events.click(
      screen.getByRole('button', { name: 'Actions: Demo Friend' }),
    )
    const actions = within(await screen.findByRole('dialog'))
    await events.click(
      actions.getByRole('button', { name: 'Remove from watchlist' }),
    )
    const ask = await question()
    expect(ask.getByText('Remove @demo_friend?')).toBeVisible()
    await events.click(ask.getByRole('button', { name: 'Remove' }))
    await waitFor(() =>
      expect(screen.queryByText('@demo_friend')).not.toBeInTheDocument(),
    )
    expect(calls).toContainEqual({
      method: 'DELETE',
      path: `/api/v1/watchlists/${mine.id}/members/${demoFriend.user_id}`,
      body: null,
    })
  })

  it('lets the owner hand the list over and become a member', async () => {
    const { calls, events } = await openMine()
    await events.click(
      screen.getByRole('button', { name: 'Actions: Demo Friend' }),
    )
    await events.click(
      await screen.findByRole('button', { name: 'Transfer ownership' }),
    )
    const ask = await question()
    expect(ask.getByText(/You stay as a member/)).toBeVisible()
    await events.click(ask.getByRole('button', { name: 'Transfer' }))
    await waitFor(() =>
      expect(screen.queryByLabelText('Name')).not.toBeInTheDocument(),
    )
    expect(bodies(calls, 'PUT', /\/owner$/)).toEqual([
      { user_id: demoFriend.user_id },
    ])
    for (const name of ['Actions: Demo Friend', 'Delete watchlist']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
  })

  it('deletes the list after saying what is lost; nothing calls it unavailable', async () => {
    const third = demoWatchlist('Third')
    const { calls, events, router } = openWatchlist(
      address(mine),
      [mine, theirs, third],
      { members: both },
    )
    await events.click(
      await screen.findByRole('button', { name: 'Delete watchlist' }),
    )
    const ask = await question()
    expect(ask.getByText(/All members will lose 0 titles/)).toBeVisible()
    await events.click(ask.getByRole('button', { name: 'Delete' }))
    expect(
      await screen.findByRole('link', { name: /Anime club/ }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/watchlist')
    expect(
      screen.queryByRole('link', { name: /Movie night/ }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/is unavailable/)).not.toBeInTheDocument()
    // Nothing asks for a list that is not there any more.
    const deleted = calls.findIndex(({ method }) => method === 'DELETE')
    const later = calls.slice(deleted + 1).map(({ path }) => path)
    expect(later).not.toContain(`/api/v1/watchlists/${mine.id}`)
  })

  it('says why the list was not deleted', async () => {
    const { events } = await openMine({
      before: ({ method, path }) =>
        method === 'DELETE' && LISTS.test(path)
          ? json(503, { error: { code: 'service_unavailable' } })
          : undefined,
    })
    await events.click(screen.getByRole('button', { name: 'Delete watchlist' }))
    const ask = await question()
    await events.click(ask.getByRole('button', { name: 'Delete' }))
    expect(await ask.findByRole('alert')).toBeVisible()
  })

  it.each([
    [2, both, /@demo_friend joined first and will become owner/, 'Leave'],
    [1, [demoMember()], /You are the last member/, 'Leave and delete'],
  ])(
    'tells an owner of %i what leaving does',
    async (count, members, text, button) => {
      const list = { ...mine, member_count: count }
      const { events } = openWatchlist(address(list), [list, theirs], {
        members,
      })
      await screen.findByText('@demo_user')
      await events.click(
        screen.getByRole('button', { name: 'Leave watchlist' }),
      )
      const ask = await question()
      expect(ask.getByText(text)).toBeVisible()
      expect(ask.getByRole('button', { name: button })).toBeEnabled()
    },
  )

  it('gives a member only leaving, labels and a list of their own', async () => {
    const { calls, events, router } = openWatchlist(
      address(theirs),
      [mine, theirs],
      {
        members: [
          { ...demoFriend, role: 'owner' },
          demoMember({ role: 'member' }),
        ],
      },
    )
    await screen.findByText('@demo_friend')
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /Invite/ }),
    ).not.toBeInTheDocument()
    for (const name of [/Actions:/, 'Delete watchlist']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
    expect(screen.getByRole('link', { name: /Labels/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /New watchlist/ })).toBeVisible()

    await events.click(screen.getByRole('button', { name: 'Leave watchlist' }))
    const ask = await question()
    expect(ask.getByText('Your ratings will be removed.')).toBeVisible()
    await events.click(ask.getByRole('button', { name: 'Leave' }))
    // The only list left opens at once.
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/watchlist/${mine.id}`),
    )
    expect(calls).toContainEqual({
      method: 'DELETE',
      path: `/api/v1/watchlists/${theirs.id}/members/${demoUser().id}`,
      body: null,
    })
  })
})
