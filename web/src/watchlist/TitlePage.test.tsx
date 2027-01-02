import { onlineManager } from '@tanstack/react-query'
import { act, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { PlanTitleAdd, TitleResponse } from '@/api/generated'
import { json, type FakeRoutes } from '@/test/fakeApi'
import { demoItem } from '@/test/fakePlans'
import { DEMO_GENRES, demoLabel, demoTitle } from '@/test/fakeTitles'
import { demoMember, demoWatchlist } from '@/test/fakeWatchlists'
import {
  bodies,
  demoFriend,
  openWatchlist,
  shownTitles,
} from '@/test/openWatchlist'
import { addDays } from '@/workouts/calendarDates'
import { todayIn } from '@/workouts/format'

const alone = demoWatchlist('Mine', {
  title_counts: { total: 1, want: 1, now: 0, pause: 0, done: 0 },
})
const shared = demoWatchlist('Movie night', {
  member_count: 2,
  title_counts: { total: 1, want: 1, now: 0, pause: 0, done: 0 },
})
const RATING = /\/rating$/

async function openTitle(
  list: typeof alone,
  changes: Partial<TitleResponse> = {},
  before?: FakeRoutes,
) {
  const title = demoTitle(list.id, 'Demo Film', changes)
  const page = openWatchlist(
    `/watchlist/${list.id}/titles/${title.id}`,
    [list],
    { titles: [title], members: [demoMember(), demoFriend], before },
  )
  await screen.findByRole('group', { name: 'Status' })
  return { title, ...page }
}

const status = (name: string) =>
  within(screen.getByRole('group', { name: 'Status' })).getByRole('button', {
    name,
  })
const rating = (value: number) =>
  screen.getByRole('button', { name: `Rating ${value}` })

describe('the card of a title', () => {
  it('tells everything about it', async () => {
    await openTitle(shared, {
      kind: 'series',
      year: 2020,
      status: 'done',
      watched_on: '2026-03-02',
      original_title: 'Demo Original',
      note: 'With popcorn',
      genres: [DEMO_GENRES[0]],
      labels: [demoLabel(shared.id, 'Cozy')],
      average_rating: 7.25,
      ratings: [{ user_id: demoFriend.user_id, rating: 6 }],
    })
    expect(
      screen.getByRole('heading', { name: 'Demo Film' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Series · 2020 · drama')).not.toHaveLength(0)
    expect(screen.getByText('Original title: Demo Original')).toBeVisible()
    expect(screen.getByText('Watched on March 2, 2026')).toBeVisible()
    expect(screen.getByText('With popcorn')).toBeVisible()
    expect(screen.getByRole('list', { name: 'Labels' })).toHaveTextContent(
      'Cozy',
    )
    const friend = await screen.findByText('@demo_friend')
    expect(friend.closest('li')).toHaveTextContent('6')
    expect(screen.getByText('Average').closest('li')).toHaveTextContent('7.3')
  })

  it('shows no average in a list of one', async () => {
    await openTitle(alone, { average_rating: 8, my_rating: 8 })
    expect(rating(8)).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Average')).not.toBeInTheDocument()
  })

  it('goes into the plan of the day', async () => {
    const PLAN = /\/plan\/titles$/
    const { calls, events, title } = await openTitle(
      shared,
      {},
      ({ path, body }) =>
        PLAN.test(path)
          ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a PlanTitleAdd
            json(201, demoItem('Demo Film', body as PlanTitleAdd))
          : undefined,
    )
    const ask = async () => {
      await events.click(
        screen.getByRole('button', { name: 'Put it into the plan' }),
      )
      return within(
        await screen.findByRole('dialog', { name: 'When will we watch it?' }),
      )
    }
    let sheet = await ask()
    await events.click(sheet.getByRole('button', { name: 'Tomorrow' }))
    await events.click(
      sheet.getByRole('button', { name: 'Put it into the plan' }),
    )
    expect(
      await screen.findByText('In the plan: tomorrow, 21:00'),
    ).toBeInTheDocument()

    sheet = await ask()
    await events.click(sheet.getByRole('button', { name: 'Another day' }))
    const day = sheet.getByLabelText('Day', { selector: 'input' })
    await events.clear(day)
    await events.type(day, '2030-03-04')
    await events.click(sheet.getByLabelText(/^Start/))
    await events.click(screen.getByRole('button', { name: 'No time' }))
    await events.click(
      sheet.getByRole('button', { name: 'Put it into the plan' }),
    )
    expect(await screen.findByText('In the plan: March 4')).toBeInTheDocument()
    const today = todayIn(null)
    expect(bodies(calls, 'POST', PLAN)).toEqual([
      { title_id: title.id, day: addDays(today, 1), start: '21:00' },
      { title_id: title.id, day: '2030-03-04', start: null },
    ])

    // There is nothing to plan about one that is watched.
    await events.click(status('Watched'))
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Put it into the plan' }),
      ).toBeNull(),
    )
  })

  it('takes the poster from TMDB without telling it where from', async () => {
    const { container } = await openTitle(alone, { poster_path: '/demo.jpg' })
    const poster = container.querySelector('.title-cover img')
    expect(poster).toHaveAttribute(
      'src',
      'https://image.tmdb.org/t/p/w780/demo.jpg',
    )
    expect(poster).toHaveAttribute('referrerpolicy', 'no-referrer')
  })

  it('saves taps at once and in their order, none is lost', async () => {
    const { calls, events } = await openTitle(alone)
    await events.click(status('Watched'))
    await events.click(rating(7))
    await events.click(rating(9))
    // On the screen before the server has answered.
    expect(status('Watched')).toHaveAttribute('aria-pressed', 'true')
    expect(rating(9)).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() =>
      expect(bodies(calls, 'PUT', RATING)).toEqual([
        { rating: 7 },
        { rating: 9 },
      ]),
    )
    expect(bodies(calls, 'PATCH', /\/titles\//)).toEqual([{ status: 'done' }])

    await events.click(screen.getByRole('button', { name: 'Clear' }))
    await waitFor(() => expect(bodies(calls, 'DELETE', RATING)).toHaveLength(1))
    expect(rating(9)).toHaveAttribute('aria-pressed', 'false')
    expect(
      screen.queryByRole('button', { name: 'Clear' }),
    ).not.toBeInTheDocument()
  })

  it('returns the old value when it was not saved, and says so', async () => {
    const { events } = await openTitle(alone, { my_rating: 5 }, ({ method }) =>
      method === 'PUT'
        ? json(503, { error: { code: 'service_unavailable' } })
        : undefined,
    )
    await events.click(rating(9))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved.')
    expect(rating(5)).toHaveAttribute('aria-pressed', 'true')
    expect(rating(9)).toHaveAttribute('aria-pressed', 'false')
  })

  it('marks one more episode and takes it back', async () => {
    const { calls, events } = await openTitle(alone, {
      kind: 'series',
      status: 'now',
      season: 2,
      episode: 4,
    })
    await events.click(screen.getByRole('button', { name: '+1 episode' }))
    expect(await screen.findByText('Season 2, episode 5')).toBeVisible()
    await events.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() =>
      expect(bodies(calls, 'PATCH', /\/titles\//)).toEqual([
        { season: 2, episode: 5 },
        { season: 2, episode: 4 },
      ]),
    )
  })

  it('shows the place of a series only while it is being watched', async () => {
    const { events } = await openTitle(alone, {
      kind: 'series',
      status: 'pause',
      season: 2,
      episode: 4,
    })
    expect(screen.getByText('Season')).toHaveTextContent('Season2')
    expect(
      screen.queryByRole('button', { name: '+1 episode' }),
    ).not.toBeInTheDocument()
    await events.click(status('Watched'))
    expect(screen.queryByText('Season')).not.toBeInTheDocument()
  })

  it('without a network only shows it', async () => {
    await openTitle(alone, { my_rating: 5 })
    act(() => onlineManager.setOnline(false))
    expect(status('Watched')).toBeDisabled()
    expect(rating(9)).toBeDisabled()
    for (const name of ['Clear', 'Remove']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
  })

  it('goes back to the same filters, and removes the title after a question', async () => {
    const other = demoTitle(shared.id, 'Other Film')
    const title = demoTitle(shared.id, 'Demo Film')
    const { calls, events, router } = openWatchlist(
      `/watchlist/${shared.id}?sort=title`,
      [shared],
      { titles: [title, other] },
    )
    await events.click(await screen.findByRole('link', { name: /Demo Film/ }))
    expect(router.state.location.search).toBe('?sort=title')
    await events.click(await screen.findByRole('button', { name: 'Remove' }))
    const question = within(await screen.findByRole('alertdialog'))
    expect(question.getByText('Remove Demo Film?')).toBeVisible()
    expect(question.getByText(/Everyone will lose/)).toBeVisible()
    await events.click(question.getByRole('button', { name: 'Remove' }))

    await waitFor(() => expect(shownTitles()).toEqual(['Other Film']))
    expect(router.state.location.search).toBe('?sort=title')
    expect(screen.getByText('Demo Film removed')).toBeInTheDocument()
    expect(bodies(calls, 'DELETE', /\/titles\//)).toHaveLength(1)
  })

  it('says when it is gone, and Back leads to the list', async () => {
    const { events, router } = openWatchlist(
      `/watchlist/${shared.id}/titles/00000000-0000-4000-8000-00000000dead`,
      [shared],
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load')
    await events.click(screen.getByRole('link', { name: 'Back' }))
    expect(router.state.location.pathname).toBe(`/watchlist/${shared.id}`)
  })
})
