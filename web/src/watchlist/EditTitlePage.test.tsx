import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TitleResponse } from '@/api/generated'
import { json } from '@/test/fakeApi'
import { DEMO_GENRES, demoLabel, demoTitle } from '@/test/fakeTitles'
import { demoWatchlist } from '@/test/fakeWatchlists'
import { bodies, openWatchlist } from '@/test/openWatchlist'

afterEach(() => {
  vi.useRealTimers()
})

const [drama, comedy] = DEMO_GENRES
const list = demoWatchlist('Movie night', {
  title_counts: { total: 1, want: 1, now: 0, pause: 0, done: 0 },
})
const cozy = demoLabel(list.id, 'Cozy')

/** From the card of the title to its form, as a member goes. */
async function openForm(
  changes: Partial<TitleResponse> = {},
  options: Parameters<typeof openWatchlist>[2] = {},
) {
  const title = demoTitle(list.id, 'Demo Film', changes)
  const card = `/watchlist/${list.id}/titles/${title.id}`
  const page = openWatchlist(card, [list], {
    titles: [title],
    labels: [cozy],
    ...options,
  })
  const edit = await screen.findAllByRole('link', { name: 'Edit' })
  await page.events.click(edit[0])
  await screen.findByRole('heading', { name: 'Edit' })
  return { title, card, ...page }
}

const sent = (calls: Parameters<typeof bodies>[0]) =>
  bodies(calls, 'PATCH', /\/titles\//)
const chip = async (group: string, name: string) =>
  within(await screen.findByRole('group', { name: group })).getByRole(
    'button',
    { name },
  )

describe('the form of a title', () => {
  it('saves everything that changed together and returns to the card', async () => {
    vi.useFakeTimers({
      shouldAdvanceTime: true,
      now: new Date(2026, 4, 9, 23, 30),
    })
    const { calls, card, events, router } = await openForm({ genres: [drama] })
    // Nothing to save yet.
    expect(
      screen.queryByRole('button', { name: 'Save' }),
    ).not.toBeInTheDocument()
    await events.click(await chip('Status', 'Watched'))
    // Today in the member's own time zone.
    expect(screen.getByLabelText('Watched on')).toHaveValue('2026-05-09')
    await events.click(await chip('Labels', 'Cozy'))
    await events.type(screen.getByLabelText('Note'), 'With popcorn')
    await events.click(await chip('Genres', 'Drama'))
    await events.click(await chip('Genres', 'Comedy'))
    await events.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(card))
    expect(sent(calls)).toEqual([
      {
        status: 'done',
        watched_on: '2026-05-09',
        note: 'With popcorn',
        genre_ids: [comedy.id],
        label_ids: [cozy.id],
      },
    ])
    // On the card: the form, still closing, holds the same text in its field.
    expect(
      await screen.findByText('With popcorn', { ignore: 'textarea' }),
    ).toBeVisible()
    // The form is not left behind in the history.
    expect(router.state.historyAction).toBe('POP')
  })

  it('accepts only whole numbers for the place in a series', async () => {
    const { calls, events } = await openForm({
      kind: 'series',
      status: 'now',
      season: 1,
      episode: 3,
    })
    const episode = screen.getByLabelText('Episode')
    await events.clear(episode)
    await events.type(episode, '4a')
    expect(screen.getByText('A whole number from 1')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await events.type(episode, '{Backspace}')
    await events.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent(calls)).toEqual([{ episode: 4 }]))
  })

  it('lets only a title added by hand change its year', async () => {
    const first = await openForm({ tmdb_id: 1, tmdb_type: 'movie', year: 2000 })
    expect(screen.queryByLabelText('Year')).not.toBeInTheDocument()
    first.unmount()
    await openForm({ year: 2000 })
    expect(screen.getByLabelText('Year')).toHaveValue('2000')
  })

  it('asks about unsaved changes and saves them on the way out', async () => {
    const { calls, card, events, router } = await openForm()
    await events.type(screen.getByLabelText('Note'), 'Later')
    await events.click(screen.getByRole('link', { name: 'Back' }))
    const question = within(await screen.findByRole('dialog'))
    expect(question.getByText(/Demo Film aren’t saved/)).toBeVisible()
    await events.click(question.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(card))
    expect(sent(calls)).toEqual([{ note: 'Later' }])
  })

  it('stays with the changes when they were not saved', async () => {
    const { events, router } = await openForm(
      {},
      {
        before: ({ method }) =>
          method === 'PATCH'
            ? json(503, { error: { code: 'service_unavailable' } })
            : undefined,
      },
    )
    await events.type(screen.getByLabelText('Note'), 'Later')
    await events.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved.')
    expect(screen.getByLabelText('Note')).toHaveValue('Later')
    expect(router.state.location.pathname).toMatch(/\/edit$/)
  })
})
