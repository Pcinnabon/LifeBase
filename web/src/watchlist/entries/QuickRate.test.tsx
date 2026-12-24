import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { json, type FakeRoutes } from '@/test/fakeApi'
import { demoTitle } from '@/test/fakeTitles'
import { demoWatchlist } from '@/test/fakeWatchlists'
import { bodies, openWatchlist } from '@/test/openWatchlist'

const list = demoWatchlist('Movie night', {
  title_counts: { total: 4, want: 1, now: 0, pause: 0, done: 3 },
})
const titles = [
  demoTitle(list.id, 'First', { status: 'done' }),
  demoTitle(list.id, 'Second', { status: 'done' }),
  demoTitle(list.id, 'Rated', { status: 'done', my_rating: 7 }),
  demoTitle(list.id, 'Wanted'),
]
const RATING = /\/rating$/

/** Opened from the second title: it comes first. */
async function openSheet(before?: FakeRoutes) {
  const page = openWatchlist(`/watchlist/${list.id}`, [list], {
    titles,
    before,
  })
  await page.events.click(
    await screen.findByRole('button', { name: 'Rate: Second' }),
  )
  const dialog = await screen.findByRole('dialog', { name: 'Quick rating' })
  await within(dialog).findByRole('heading', { name: 'Second' })
  return { ...page, dialog, sheet: within(dialog) }
}

describe('quick rating', () => {
  it('goes through what the member watched and has not rated', async () => {
    const { calls, events, dialog, sheet } = await openSheet()
    expect(dialog).toHaveTextContent('1 of 2')
    await events.click(sheet.getByRole('button', { name: 'Rating 9' }))
    // The chosen number is seen before the next title comes.
    expect(sheet.getByRole('button', { name: 'Rating 9' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(sheet.getByRole('heading', { name: 'Second' })).toBeVisible()
    await sheet.findByRole('heading', { name: 'First' })
    await events.click(sheet.getByRole('button', { name: 'Rating 6' }))
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    expect(screen.getByText('Every watched title is rated')).toBeInTheDocument()
    expect(bodies(calls, 'PUT', RATING)).toEqual([{ rating: 9 }, { rating: 6 }])
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /^Rate:/ }),
      ).not.toBeInTheDocument(),
    )
  })

  it('goes back to the previous title to rate it again or to leave it', async () => {
    const { calls, events, sheet } = await openSheet()
    // The first title has nothing before it.
    expect(sheet.getByRole('button', { name: 'Back' })).toBeDisabled()
    await events.click(sheet.getByRole('button', { name: 'Rating 2' }))
    await sheet.findByRole('heading', { name: 'First' })
    await events.click(sheet.getByRole('button', { name: 'Back' }))
    expect(sheet.getByRole('heading', { name: 'Second' })).toBeVisible()
    expect(sheet.getByRole('button', { name: 'Rating 2' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // It is rated already, so there is nothing to skip.
    expect(
      sheet.queryByRole('button', { name: 'Skip' }),
    ).not.toBeInTheDocument()
    await events.click(sheet.getByRole('button', { name: 'Next' }))
    expect(sheet.getByRole('heading', { name: 'First' })).toBeVisible()

    await events.click(sheet.getByRole('button', { name: 'Back' }))
    await events.click(sheet.getByRole('button', { name: 'Rating 3' }))
    await sheet.findByRole('heading', { name: 'First' })
    expect(bodies(calls, 'PUT', RATING)).toEqual([{ rating: 2 }, { rating: 3 }])
  })

  it('goes back to a skipped title too', async () => {
    const { events, sheet } = await openSheet()
    await events.click(sheet.getByRole('button', { name: 'Skip' }))
    await events.click(sheet.getByRole('button', { name: 'Back' }))
    expect(sheet.getByRole('heading', { name: 'Second' })).toBeVisible()
    expect(sheet.getByRole('button', { name: 'Skip' })).toBeVisible()
  })

  it('can be closed at any title', async () => {
    const { events, dialog, sheet } = await openSheet()
    await events.click(sheet.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
  })

  it('skips a title and finishes without rating it', async () => {
    const { calls, events, dialog, sheet } = await openSheet()
    await events.click(sheet.getByRole('button', { name: 'Skip' }))
    expect(sheet.getByRole('heading', { name: 'First' })).toBeVisible()
    expect(dialog).toHaveTextContent('2 of 2')
    await events.click(sheet.getByRole('button', { name: 'Skip' }))
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    expect(bodies(calls, 'PUT', RATING)).toEqual([])
  })

  it('stays on the title when its rating was not saved', async () => {
    const { events, sheet } = await openSheet(({ method }) =>
      method === 'PUT'
        ? json(503, { error: { code: 'service_unavailable' } })
        : undefined,
    )
    await events.click(sheet.getByRole('button', { name: 'Rating 9' }))
    expect(await sheet.findByRole('alert')).toHaveTextContent(
      'Rating not saved. Choose it again.',
    )
    expect(sheet.getByRole('heading', { name: 'Second' })).toBeVisible()
    await waitFor(() =>
      expect(sheet.getByRole('button', { name: 'Rating 9' })).toHaveAttribute(
        'aria-pressed',
        'false',
      ),
    )
  })
})
