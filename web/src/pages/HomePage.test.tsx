import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { demoWatchlist, fakeWatchlists } from '@/test/fakeWatchlists'
import { demoTitle } from '@/test/fakeTitles'
import { demoPractice, demoToday, fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'
import { combine } from '@/test/fakePrograms'
import { fakeWeights } from '@/test/fakeWeights'
import { fakeCalendar, demoEntry, CALENDAR_TODAY } from '@/test/fakeCalendar'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('hides a skipped workout and removes a weight reminder after saving', async () => {
  const workout = demoToday()
  fakeApi(
    demoUser({ enabled_sections: ['workouts'] }),
    combine(
      fakeWorkouts([workout]),
      fakeCalendar([
        demoEntry(CALENDAR_TODAY, 'rest', { program_id: workout.program_id }),
      ]),
      fakeWeights([], 70),
    ),
  )
  const events = userEvent.setup()
  renderRoute('/')
  await events.type(await screen.findByLabelText('Weight today'), '71.2')
  await events.click(screen.getByRole('button', { name: 'Save weight' }))
  expect(await screen.findByText('All done for today')).toBeInTheDocument()
  expect(screen.queryByLabelText('Weight today')).not.toBeInTheDocument()
})

it('shows only the first scheduled workout in the saved order', async () => {
  const first = demoToday({ name: 'Priority', program_id: 'priority' })
  fakeApi(
    demoUser({
      enabled_sections: ['workouts'],
      workout_program_order: [first.program_id],
    }),
    fakeWorkouts([demoToday({ name: 'Other' }), first]),
  )
  renderRoute('/')
  expect(
    await screen.findByRole('heading', { name: /Priority/ }),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('heading', { name: /Other/ }),
  ).not.toBeInTheDocument()
})

it('prefers a series and opens every watching list together', async () => {
  const counts = { total: 1, now: 1, pause: 0, done: 0, want: 0 }
  const a = demoWatchlist('Series', { title_counts: counts })
  const b = demoWatchlist('Movies', { title_counts: counts })
  const calls = fakeApi(
    demoUser({ enabled_sections: ['watchlist'] }),
    fakeWatchlists([a, b], {
      titles: [
        demoTitle(a.id, 'Rivers', {
          status: 'now',
          kind: 'series',
          season: 1,
          episode: 3,
        }),
        demoTitle(b.id, 'Seas', {
          status: 'now',
          updated_at: '2026-02-01T00:00:00Z',
        }),
      ],
    }),
  )
  const events = userEvent.setup()
  renderRoute('/')
  await events.click(await screen.findByRole('button', { name: /Rivers/ }))
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Watching now' }),
  )
  expect(await dialog.findByText('Seas')).toBeInTheDocument()
  await events.click(await dialog.findByText('Rivers'))
  await events.click(await screen.findByRole('button', { name: '+1 episode' }))
  const undo = await screen.findByRole('button', { name: 'Undo' })
  await waitFor(() => expect(undo).toBeEnabled())
  await events.click(undo)
  await waitFor(() =>
    expect(
      calls.filter((call) => call.method === 'PATCH').map((call) => call.body),
    ).toEqual([{ episode: 4 }, { episode: 3 }]),
  )
})

it('asks for the practice version before starting a session from home', async () => {
  const calls = fakeApi(
    demoUser({ enabled_sections: ['workouts'] }),
    fakeWorkouts([demoPractice()]),
  )
  const events = userEvent.setup()
  renderRoute('/')
  await events.click(await screen.findByRole('button', { name: 'Start' }))
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Morning routine' }),
  )
  expect(calls.some((call) => call.method === 'POST')).toBe(false)
  await events.click(dialog.getByRole('button', { name: 'Short version' }))
  expect(await screen.findByText('0 of 1 items')).toBeInTheDocument()
  expect(calls.find((call) => call.method === 'POST')?.body).toMatchObject({
    version: 'short',
  })
})
