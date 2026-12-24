import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MediaSearchResult } from '@/api/generated'
import { json, type ApiCall } from '@/test/fakeApi'
import { DEMO_GENRES, demoLabel, demoTitle } from '@/test/fakeTitles'
import { demoWatchlist } from '@/test/fakeWatchlists'
import { bodies, openWatchlist, shownTitles } from '@/test/openWatchlist'

afterEach(() => {
  vi.useRealTimers()
})

const [drama, comedy] = DEMO_GENRES
const list = demoWatchlist('Movie night', {
  title_counts: { total: 1, want: 1, now: 0, pause: 0, done: 0 },
})
const cozy = demoLabel(list.id, 'Cozy')

function demoResult(
  title: string,
  changes: Partial<MediaSearchResult> = {},
): MediaSearchResult {
  return {
    tmdb_type: 'movie',
    tmdb_id: 1,
    title,
    original_title: null,
    year: null,
    poster_path: null,
    overview: null,
    suggested_kind: 'movie',
    genre_ids: [],
    title_id: null,
    ...changes,
  }
}

const media = [
  demoResult('Demo Space Film', {
    tmdb_id: 101,
    original_title: 'Demo Original',
    year: 2014,
    poster_path: '/space.jpg',
    overview: 'A made-up story.',
    genre_ids: [drama.id],
  }),
  demoResult('Demo Sequel', { tmdb_id: 102 }),
]
const sequel = demoTitle(list.id, 'Demo Sequel', {
  tmdb_type: 'movie',
  tmdb_id: 102,
})

/** From the list with its order to the search, as a member goes. */
async function openAdd(options: Parameters<typeof openWatchlist>[2] = {}) {
  const page = openWatchlist(`/watchlist/${list.id}?sort=title`, [list], {
    titles: [sequel],
    labels: [cozy],
    media,
    ...options,
  })
  await page.events.click(await screen.findByRole('link', { name: 'Add' }))
  const field = await screen.findByRole('searchbox', { name: 'Film or series' })
  return { ...page, field }
}

const searches = (calls: ApiCall[]) =>
  calls.flatMap(({ path }) => {
    const url = new URL(path, 'http://site')
    return url.pathname === '/api/v1/media/search'
      ? [url.searchParams.get('q')]
      : []
  })
const created = (calls: ApiCall[]) => bodies(calls, 'POST', /\/titles$/)

describe('adding a title', () => {
  it('finds it on TMDB, adds it and returns to the list as it was', async () => {
    vi.useFakeTimers({
      shouldAdvanceTime: true,
      now: new Date(2026, 4, 9, 23, 30),
    })
    const { calls, events, field, router } = await openAdd()
    expect(field).toHaveFocus()
    await events.type(field, 'demo')
    expect(await screen.findByText('Found on TMDB: 2')).toBeInTheDocument()
    // One request once typing pauses.
    expect(searches(calls)).toEqual(['demo'])
    const found = screen.getByRole('button', { name: /Demo Space Film/ })
    expect(found).toHaveTextContent('Movie · 2014 · drama')
    await events.click(found)

    expect(await screen.findByText('A made-up story.')).toBeVisible()
    expect(screen.getByText('2014 · TMDB')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Drama' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    for (const name of ['Comedy', 'Cozy', 'Watched', 'Add to watchlist']) {
      await events.click(screen.getByRole('button', { name }))
    }
    await waitFor(() =>
      expect(shownTitles()).toEqual(['Demo Space Film', 'Demo Sequel']),
    )
    expect(created(calls)).toEqual([
      {
        watchlist_id: list.id,
        title: 'Demo Space Film',
        kind: 'movie',
        status: 'done',
        watched_on: '2026-05-09',
        genre_ids: [drama.id, comedy.id],
        label_ids: [cozy.id],
        tmdb_type: 'movie',
        tmdb_id: 101,
        original_title: 'Demo Original',
        year: 2014,
        poster_path: '/space.jpg',
      },
    ])
    expect(router.state.location.search).toBe('?sort=title')
    expect(router.state.historyAction).toBe('POP')
    expect(
      screen.getByText('Demo Space Film added to the list'),
    ).toBeInTheDocument()
  })

  it('opens the card of what is already in the list', async () => {
    const { events, field, router } = await openAdd()
    await events.type(field, 'sequel')
    const known = await screen.findByRole('link', { name: /Demo Sequel/ })
    expect(known).toHaveTextContent('Already in the list')
    await events.click(known)
    expect(router.state.location.pathname).toBe(
      `/watchlist/${list.id}/titles/${sequel.id}`,
    )
  })

  it('waits for two letters', async () => {
    const { calls, events, field } = await openAdd()
    await events.type(field, 'd')
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(screen.getByText(/Start typing a title/)).toBeVisible()
    expect(searches(calls)).toEqual([])
  })

  it('adds by hand what TMDB does not know', async () => {
    const { calls, events, field } = await openAdd()
    await events.type(field, 'Home video')
    await screen.findByRole('heading', { name: 'No matches' })
    await events.click(screen.getByRole('link', { name: 'Add manually' }))
    const name = await screen.findByLabelText('Title')
    expect(name).toHaveValue('Home video')
    await events.clear(name)
    await events.click(screen.getByRole('button', { name: 'Series' }))
    await events.type(screen.getByLabelText('Year'), '1700')
    await events.click(screen.getByRole('button', { name: 'Add to watchlist' }))
    expect(screen.getByText('Enter a title')).toBeVisible()
    expect(screen.getByText(/A year from/)).toBeVisible()
    expect(created(calls)).toEqual([])

    await events.type(name, 'Our video')
    await events.clear(screen.getByLabelText('Year'))
    await events.type(screen.getByLabelText('Year'), '2001')
    await events.click(screen.getByRole('button', { name: 'Add to watchlist' }))
    await waitFor(() =>
      expect(created(calls)).toEqual([
        {
          watchlist_id: list.id,
          title: 'Our video',
          kind: 'series',
          status: 'want',
          genre_ids: [],
          label_ids: [],
          year: 2001,
        },
      ]),
    )
  })

  it('returns from the form to the same search', async () => {
    const { events, field } = await openAdd()
    await events.type(field, 'demo')
    await events.click(
      await screen.findByRole('button', { name: /Demo Space Film/ }),
    )
    await screen.findByText('A made-up story.')
    await events.click(screen.getByRole('link', { name: 'Back' }))
    expect(await screen.findByRole('searchbox')).toHaveValue('demo')
    expect(
      await screen.findByRole('button', { name: /Demo Space Film/ }),
    ).toBeVisible()
  })

  it('offers the form when the search is unavailable', async () => {
    const { events, field } = await openAdd({
      before: ({ path }) =>
        path.startsWith('/api/v1/media/search')
          ? json(503, { error: { code: 'media_search_unavailable' } })
          : undefined,
    })
    await events.type(field, 'demo')
    const failed = within(await screen.findByRole('alert'))
    expect(failed.getByText('TMDB search is unavailable')).toBeVisible()
    expect(failed.getByRole('button', { name: 'Try again' })).toBeEnabled()
    expect(failed.getByRole('link', { name: 'Add manually' })).toBeVisible()
  })

  it('says why it was not added', async () => {
    const { events, field, router } = await openAdd({
      before: ({ method, path }) =>
        method === 'POST' && path === '/api/v1/titles'
          ? json(409, { error: { code: 'title_already_in_watchlist' } })
          : undefined,
    })
    await events.type(field, 'space')
    await events.click(
      await screen.findByRole('button', { name: /Demo Space Film/ }),
    )
    await events.click(
      await screen.findByRole('button', { name: 'Add to watchlist' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('already')
    expect(router.state.location.pathname).toBe(`/watchlist/${list.id}/add`)
  })
})
