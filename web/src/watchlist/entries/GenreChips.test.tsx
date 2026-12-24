import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_GENRES, demoTitle } from '@/test/fakeTitles'
import { demoWatchlist } from '@/test/fakeWatchlists'
import { openWatchlist } from '@/test/openWatchlist'

const list = demoWatchlist('Movie night', {
  title_counts: { total: 1, want: 1, now: 0, pause: 0, done: 0 },
})
const sciFi = DEMO_GENRES[2]

/** jsdom has no layout: let every chip take a row of its own, so two of three fit. */
function rowsOf(chipsInRow: number) {
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(
    function offsetTop(this: HTMLElement) {
      const place = Array.from(this.parentElement?.children ?? []).indexOf(this)
      return Math.floor(place / chipsInRow) * 48
    },
  )
}

beforeEach(() => rowsOf(1))
afterEach(() => {
  vi.restoreAllMocks()
})

async function openFilters(search = '') {
  const page = openWatchlist(`/watchlist/${list.id}${search}`, [list], {
    titles: [demoTitle(list.id, 'Alpha')],
  })
  await page.events.click(
    await screen.findByRole('button', { name: /^Filters/ }),
  )
  const group = within(await screen.findByRole('group', { name: 'Genres' }))
  const names = () =>
    group
      .getAllByRole('button')
      .filter((button) => button.hasAttribute('aria-pressed'))
      .map((button) => button.textContent)
  return { ...page, group, names }
}

describe('genres', () => {
  it('show two rows and open the rest', async () => {
    const { events, group, names } = await openFilters()
    expect(names()).toEqual(['Comedy', 'Drama'])
    const more = group.getByRole('button', { name: '1 more' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    await events.click(more)
    expect(names()).toEqual(['Comedy', 'Drama', 'Science Fiction'])
    // The same button folds them back and keeps the focus.
    expect(more).toHaveFocus()
    expect(more).toHaveTextContent('Show fewer')
    await events.click(more)
    expect(names()).toEqual(['Comedy', 'Drama'])
    expect(more).toHaveFocus()
  })

  it('keep a chosen one in sight while folded', async () => {
    const { events, group, names } = await openFilters()
    await events.click(group.getByRole('button', { name: '1 more' }))
    await events.click(group.getByRole('button', { name: 'Science Fiction' }))
    // A tap does not move it; folding puts it first.
    expect(names()).toEqual(['Comedy', 'Drama', 'Science Fiction'])
    await events.click(group.getByRole('button', { name: 'Show fewer' }))
    expect(names()).toEqual(['Science Fiction', 'Comedy'])
  })

  it('open with the chosen one first', async () => {
    const { names } = await openFilters(`?genre=${sciFi.id}`)
    await waitFor(() => expect(names()).toEqual(['Science Fiction', 'Comedy']))
  })

  it('have nothing to open when all of them fit', async () => {
    rowsOf(3)
    const { group, names } = await openFilters()
    expect(names()).toHaveLength(3)
    expect(
      group.queryByRole('button', { name: /more/ }),
    ).not.toBeInTheDocument()
  })
})
