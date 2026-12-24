import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import type { ApiCall } from '@/test/fakeApi'
import { DEMO_GENRES, demoLabel, demoTitle } from '@/test/fakeTitles'
import { demoWatchlist } from '@/test/fakeWatchlists'
import { openWatchlist, shownTitles } from '@/test/openWatchlist'
import { ENTRIES_PAGE_SIZE } from './entries/useEntries'
import { watchlistTexts } from './texts'

const [drama, , sciFi] = DEMO_GENRES
const list = demoWatchlist('Movie night', {
  member_count: 2,
  title_counts: { total: 3, want: 1, now: 1, pause: 0, done: 1 },
})
const address = `/watchlist/${list.id}`
const cozy = demoLabel(list.id, 'Cozy')
const want = demoTitle(list.id, 'Alpha', {
  year: 1999,
  genres: [sciFi, drama],
  labels: [cozy],
})
const series = demoTitle(list.id, 'Beta', {
  kind: 'series',
  status: 'now',
  year: 2020,
  season: 2,
  episode: 4,
})
const watched = demoTitle(list.id, 'Gamma', {
  status: 'done',
  season: 1,
  episode: 8,
  year: 2001,
  average_rating: 8,
})
const data = { titles: [want, series, watched], labels: [cozy] }

/** What the list was asked for last (the filters also count titles). */
function lastQuery(calls: ApiCall[]): URLSearchParams {
  const asked = calls.filter((call) =>
    call.path.includes(`limit=${ENTRIES_PAGE_SIZE}`),
  )
  return new URL(asked.at(-1)?.path ?? '', 'http://site').searchParams
}

function tile(name: string): HTMLElement {
  const found = screen
    .getAllByRole('listitem')
    .find((item) => item.querySelector('b')?.textContent === name)
  if (!found) throw new Error(`No tile ${name}`)
  return found
}

describe('a watchlist', () => {
  it('shows a title with its year and genre, its place or its rating', async () => {
    openWatchlist(address, [list], data)
    await waitFor(() =>
      expect(shownTitles()).toEqual(['Alpha', 'Beta', 'Gamma']),
    )
    expect(tile('Alpha')).toHaveTextContent('1999 · science fiction')
    expect(tile('Alpha')).toHaveTextContent('Want')
    expect(tile('Beta')).toHaveTextContent('S2 E4')
    // Watched to the end: the last episode says nothing any more.
    expect(tile('Gamma')).toHaveTextContent('2001')
    expect(tile('Gamma')).not.toHaveTextContent('E8')
    expect(tile('Gamma')).toHaveTextContent('Average rating 8.0')
    expect(screen.getByRole('button', { name: 'Rate: Gamma' })).toBeVisible()
  })

  it('speaks of one person in a list of one, of several in a shared one', async () => {
    await i18n.changeLanguage('ru')
    const alone = demoWatchlist('Alone', { title_counts: list.title_counts })
    const user = { locale: 'ru' } as const
    const first = openWatchlist(`/watchlist/${alone.id}`, [alone], { user })
    const { list: texts, status } = watchlistTexts.ru
    const tabs = await screen.findByRole('navigation', { name: texts.tabs })
    expect(status.solo.want).not.toBe(status.shared.want)
    expect(tabs).toHaveTextContent(status.solo.want)
    first.unmount()

    openWatchlist(address, [list], { ...data, user })
    expect(await screen.findAllByText(status.shared.want)).not.toHaveLength(0)
  })

  it('filters by status in the tabs, and the address keeps it', async () => {
    const { calls, events, router } = openWatchlist(address, [list], data)
    await events.click(await screen.findByRole('button', { name: 'Watched 1' }))
    await waitFor(() => expect(shownTitles()).toEqual(['Gamma']))
    expect(router.state.location.search).toBe('?status=done')
    expect(lastQuery(calls).getAll('status')).toEqual(['done'])
    expect(screen.getByRole('button', { name: 'Watched 1' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('searches after a pause; Back closes the search', async () => {
    const { calls, events, router } = openWatchlist(address, [list], data)
    await events.click(
      await screen.findByRole('button', { name: 'Search watchlist' }),
    )
    const field = screen.getByRole('searchbox', { name: 'Search watchlist' })
    expect(field).toHaveFocus()
    await events.type(field, 'bet')
    expect(await screen.findByText('Results: 1')).toBeInTheDocument()
    await waitFor(() => expect(shownTitles()).toEqual(['Beta']))
    // One request for the finished word, not one for every letter.
    expect(calls.filter((call) => /[?&]q=/.test(call.path))).toHaveLength(1)

    await events.click(screen.getByRole('button', { name: 'Clear' }))
    expect(field).toHaveValue('')
    expect(field).toHaveFocus()
    await waitFor(() => expect(shownTitles()).toHaveLength(3))
    await events.click(screen.getByRole('link', { name: 'Back' }))
    expect(
      await screen.findByRole('heading', { name: 'Movie night' }),
    ).toBeInTheDocument()
    expect(router.state.location.search).not.toContain('q=')
  })

  it('collects filters in a window and uses them together', async () => {
    const { calls, events } = openWatchlist(address, [list], data)
    await events.click(await screen.findByRole('button', { name: 'Filters' }))
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Filters and sorting' }),
    )
    const pick = async (group: string, name: string) =>
      events.click(
        within(await dialog.findByRole('group', { name: group })).getByRole(
          'button',
          { name },
        ),
      )
    await pick('Genres', 'Drama')
    await pick('Labels', 'Cozy')
    await pick('Sort by', 'Title')
    // The button knows how many there will be; the list waits for it.
    await dialog.findByRole('button', { name: 'Show · 1' })
    expect(shownTitles()).toHaveLength(3)
    await events.click(dialog.getByRole('button', { name: 'Show · 1' }))

    await waitFor(() => expect(shownTitles()).toEqual(['Alpha']))
    const query = lastQuery(calls)
    expect(query.get('genre_id')).toBe(drama.id)
    expect(query.get('label_id')).toBe(cozy.id)
    expect(query.get('sort')).toBe('title')
    expect(screen.getByRole('button', { name: 'Filters: 3' })).toBeVisible()

    await events.click(
      screen.getByRole('button', { name: 'Remove the filter: Drama' }),
    )
    expect(
      await screen.findByRole('button', { name: 'Filters: 2' }),
    ).toBeVisible()
  })

  it('says when nothing matches and clears everything', async () => {
    const { events } = openWatchlist(`${address}?kind=anime`, [list], data)
    expect(
      await screen.findByRole('heading', { name: 'No matches' }),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Clear' }))
    await waitFor(() => expect(shownTitles()).toHaveLength(3))
  })

  it('when empty has only the way to add the first title', async () => {
    const empty = demoWatchlist('Empty')
    const { events, router } = openWatchlist(`/watchlist/${empty.id}`, [empty])
    await screen.findByRole('heading', { name: 'No titles yet' })
    expect(
      screen.queryByRole('button', { name: 'Filters' }),
    ).not.toBeInTheDocument()
    await events.click(screen.getByRole('link', { name: 'Add a title' }))
    expect(router.state.location.pathname).toBe(`/watchlist/${empty.id}/add`)
  })

  it('loads a long list in parts', async () => {
    const count = ENTRIES_PAGE_SIZE + 3
    const long = demoWatchlist('Long', {
      title_counts: { total: count, want: count, now: 0, pause: 0, done: 0 },
    })
    const { events } = openWatchlist(`/watchlist/${long.id}`, [long], {
      titles: Array.from({ length: count }, (_, index) =>
        demoTitle(long.id, `Film ${index + 1}`),
      ),
    })
    await waitFor(() => expect(shownTitles()).toHaveLength(ENTRIES_PAGE_SIZE))
    expect(
      screen.getByText(`${ENTRIES_PAGE_SIZE} of ${count} shown`),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Show more' }))
    await waitFor(() => expect(shownTitles()).toHaveLength(count))
    expect(
      screen.queryByRole('button', { name: 'Show more' }),
    ).not.toBeInTheDocument()
  })
})

describe('a watchlist on a computer', () => {
  it('opens a title beside the list without leaving it', async () => {
    const { events, router } = openWatchlist(address, [list], {
      ...data,
      wide: true,
    })
    expect(
      await screen.findByRole('heading', { name: 'Choose a title' }),
    ).toBeInTheDocument()
    await events.click(await screen.findByRole('link', { name: /Beta/ }))
    const card = await screen.findByRole('complementary', { name: 'Beta' })
    expect(within(card).getByText('Series · 2020')).toBeInTheDocument()
    await waitFor(() => expect(shownTitles()).toHaveLength(3))
    expect(router.state.location.pathname).toBe(
      `${address}/titles/${series.id}`,
    )
    expect(await screen.findByRole('link', { name: /Beta/ })).toHaveAttribute(
      'aria-current',
      'true',
    )
  })
})
