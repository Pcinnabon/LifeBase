import { act, screen, waitFor, within } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { demoWatchlist, OVER_LIMIT_NAME } from '@/test/fakeWatchlists'
import { bodies, openWatchlist } from '@/test/openWatchlist'

const NOWHERE = '/watchlist/00000000-0000-4000-8000-00000000dead'

describe('the page of all watchlists', () => {
  it('without a watchlist offers to create one and opens it', async () => {
    const { calls, events, router } = openWatchlist('/watchlist', [])
    expect(
      await screen.findByRole('heading', {
        name: 'Create your first watchlist',
      }),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Create watchlist' }))
    const dialog = within(await screen.findByRole('dialog'))
    const create = dialog.getByRole('button', { name: 'Create' })
    expect(create).toBeDisabled()
    await events.type(dialog.getByLabelText('Name'), '  Movie night ')
    await events.click(create)

    expect(
      await screen.findByRole('heading', { name: 'Movie night' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toMatch(/^\/watchlist\/.+/)
    expect(bodies(calls, 'POST', /\/watchlists$/)).toEqual([
      { name: 'Movie night' },
    ])
    // The first visit to the section is over.
    expect(bodies(calls, 'PATCH', /\/me$/)).toEqual([
      { completed_section_setups: ['workouts', 'watchlist'] },
    ])
  })

  it('can be skipped on the first visit', async () => {
    const { calls, events, router } = openWatchlist('/watchlist', [])
    await events.click(await screen.findByRole('button', { name: 'Skip' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(bodies(calls, 'PATCH', /\/me$/)).toHaveLength(1)
  })

  it('shows why a watchlist was not created', async () => {
    const { events } = openWatchlist('/watchlist', [])
    await events.click(
      await screen.findByRole('button', { name: 'Create watchlist' }),
    )
    const dialog = within(await screen.findByRole('dialog'))
    await events.type(dialog.getByLabelText('Name'), OVER_LIMIT_NAME)
    await events.click(dialog.getByRole('button', { name: 'Create' }))
    expect(await dialog.findByText(/maximum number of lists/)).toBeVisible()
  })

  it('opens the only watchlist at once', async () => {
    const only = demoWatchlist('Movie night')
    const { router } = openWatchlist('/watchlist', [only])
    expect(
      await screen.findByRole('heading', { name: 'Movie night' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(`/watchlist/${only.id}`)
    expect(screen.queryByRole('link', { name: 'Back' })).not.toBeInTheDocument()
  })

  it('with several shows what is in each, and Back returns to them', async () => {
    const { events, router } = openWatchlist('/watchlist', [
      demoWatchlist('Movie night', {
        title_counts: { total: 3, want: 2, now: 0, pause: 0, done: 1 },
      }),
      demoWatchlist('Anime club', { my_role: 'member', member_count: 3 }),
    ])
    const mine = await screen.findByRole('link', { name: /Movie night/ })
    expect(mine).toHaveTextContent('Only me')
    expect(mine).toHaveTextContent('2 want')
    expect(mine).toHaveTextContent('1 watched')
    expect(mine).not.toHaveTextContent('paused')
    const shared = screen.getByRole('link', { name: /Anime club/ })
    expect(shared).toHaveTextContent('3 members')
    expect(shared).toHaveTextContent('No titles yet')

    await events.click(shared)
    await screen.findByRole('heading', { name: 'Anime club' })
    await events.click(screen.getByRole('link', { name: 'Back' }))
    await screen.findByRole('link', { name: /Movie night/ })
    // Back in the history, not one more page in it.
    expect(router.state.historyAction).toBe('POP')
  })

  it('says that a watchlist is gone, and closing that opens the only one left', async () => {
    const { calls, events, router } = openWatchlist(NOWHERE, [
      demoWatchlist('Movie night'),
    ])
    expect(
      await screen.findByText('The watchlist is unavailable'),
    ).toBeVisible()
    expect(router.state.location.pathname).toBe('/watchlist')
    expect(screen.getByRole('link', { name: /Movie night/ })).toBeVisible()
    // The page that is being left does not ask for it again.
    expect(bodies(calls, 'GET', /00000000dead$/)).toHaveLength(1)
    const [close] = screen.getAllByRole('button', { name: 'Close' })
    await events.click(close)
    expect(
      await screen.findByRole('heading', { name: 'Movie night' }),
    ).toBeInTheDocument()
  })

  it('without a network only shows them', async () => {
    openWatchlist('/watchlist', [demoWatchlist('One'), demoWatchlist('Two')])
    await screen.findByRole('link', { name: /One/ })
    act(() => onlineManager.setOnline(false))
    expect(screen.getByRole('status')).toHaveTextContent('This is a saved copy')
    expect(
      screen.queryByRole('button', { name: 'Create watchlist' }),
    ).not.toBeInTheDocument()
  })
})
