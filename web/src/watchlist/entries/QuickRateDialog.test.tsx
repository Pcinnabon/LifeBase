import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { TitleResponse } from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { demoTitle } from '@/test/fakeTitles'
import { demoWatchlist, fakeWatchlists } from '@/test/fakeWatchlists'
import { renderRoute } from '@/test/render'

const watchlist = demoWatchlist('Movie night', {
  title_counts: { total: 4, want: 1, now: 0, pause: 0, done: 3 },
})

async function open(titles: TitleResponse[]) {
  const calls = fakeApi(demoUser(), fakeWatchlists([watchlist], { titles }))
  const events = userEvent.setup()
  renderRoute(`/watchlist/${watchlist.id}`)
  await screen.findAllByRole('article')
  return { calls, events }
}

describe('quick rating', () => {
  it('offers only watched entries without my rating and rates them one by one', async () => {
    const { calls, events } = await open([
      demoTitle(watchlist.id, 'First Film', { status: 'done' }),
      demoTitle(watchlist.id, 'Second Film', { status: 'done' }),
      demoTitle(watchlist.id, 'Rated Film', { status: 'done', my_rating: 7 }),
      demoTitle(watchlist.id, 'Wanted Film', { status: 'want' }),
    ])

    await events.click(
      await screen.findByRole('button', { name: 'Rate 2 watched' }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('1 of 2')
    const first = within(dialog).getByRole('heading', { level: 3 }).textContent

    await events.click(within(dialog).getByRole('button', { name: 'Rating 9' }))
    await waitFor(() => expect(dialog).toHaveTextContent('2 of 2'))
    const rated = calls.filter(
      (call) => call.method === 'PUT' && call.path.endsWith('/rating'),
    )
    expect(rated).toHaveLength(1)
    expect(rated[0].body).toEqual({ rating: 9 })
    expect(
      within(dialog).getByRole('heading', { level: 3 }),
    ).not.toHaveTextContent(first ?? '')

    await events.click(within(dialog).getByRole('button', { name: 'Skip' }))
    expect(
      await within(dialog).findByRole('heading', { name: 'All done' }),
    ).toBeInTheDocument()
    expect(dialog).toHaveTextContent(
      'You rated 1 entry. 1 skipped: they stay in the list for later.',
    )
    await events.click(
      within(dialog).getByRole('button', { name: 'Back to the list' }),
    )
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    // One watched entry is still unrated: the button counts it.
    expect(
      await screen.findByRole('button', { name: 'Rate 1 watched' }),
    ).toBeInTheDocument()
  })

  it('is not offered when every watched entry has my rating', async () => {
    await open([
      demoTitle(watchlist.id, 'Rated Film', { status: 'done', my_rating: 7 }),
      demoTitle(watchlist.id, 'Wanted Film', { status: 'want' }),
    ])

    expect(
      screen.queryByRole('button', { name: /^Rate \d+ watched$/ }),
    ).not.toBeInTheDocument()
  })
})
