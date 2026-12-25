import { onlineManager } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getGetCurrentUserQueryKey,
  getGetWorkoutsTodayQueryKey,
  type UserResponse,
} from '@/api/generated'
import { hideToast } from '@/components/toastStore'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import { CALENDAR_TODAY, demoEntry, fakeCalendar } from '@/test/fakeCalendar'
import { combine } from '@/test/fakePrograms'
import { demoTitle } from '@/test/fakeTitles'
import {
  demoInvitation,
  demoWatchlist,
  fakeWatchlists,
} from '@/test/fakeWatchlists'
import { fakeWeights } from '@/test/fakeWeights'
import { demoItem, demoPlan, fakePlans } from '@/test/fakePlans'
import {
  demoRoutineToday,
  demoToday,
  fakeWorkouts,
  newSession,
} from '@/test/fakeWorkouts'
import { renderRoute, testQueryClient } from '@/test/render'
import { markFirstVisit } from './HomeVisit'

afterEach(() => {
  onlineManager.setOnline(true)
  markFirstVisit(undefined)
  for (let id = 0; id < 50; id += 1) hideToast(id)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const both: Partial<UserResponse> = {
  enabled_sections: ['workouts', 'watchlist'],
}
const everything: Partial<UserResponse> = {
  enabled_sections: ['workouts', 'watchlist', 'health'],
}
const onlyWorkouts: Partial<UserResponse> = { enabled_sections: ['workouts'] }

function open(user: Partial<UserResponse>, ...routes: FakeRoutes[]) {
  const calls = fakeApi(demoUser(user), combine(...routes))
  return { calls, ...renderRoute('/') }
}

const counts = { total: 1, now: 1, pause: 0, done: 0, want: 0 }
const weekend = demoWatchlist('Weekend', { title_counts: counts })
const rivers = demoTitle(weekend.id, 'Rivers', {
  status: 'now',
  kind: 'series',
  season: 1,
  episode: 3,
})
const cinema = () => fakeWatchlists([weekend], { titles: [rivers] })
const yesterday = { date: '2026-03-03', weight_kg: 72.4 }

/** The rows of a block with this heading. */
const rowsOf = async (name: string) => {
  const block = (await screen.findByRole('heading', { name })).closest(
    'section',
  )
  return [...block!.querySelectorAll('button, a')].map((row) => row.textContent)
}
const also = () => rowsOf('Also today')

/** The plan of a day with one workout of the program `demoToday`. */
const trains = () =>
  fakePlans(
    demoPlan({
      today: CALENDAR_TODAY,
      items: [
        demoItem('Home basics', {
          source_section: 'workouts',
          source_ref: `${demoToday().program_id}:${CALENDAR_TODAY}`,
          kind: 'routine',
          day: CALENDAR_TODAY,
          start: '19:30',
          fixed_day: true,
          editable: false,
          completion: 'section',
          link: '/workouts',
        }),
      ],
    }),
  )

describe('Today', () => {
  it('is the plan of the day in the colour of LifeBase', async () => {
    open(onlyWorkouts, trains(), fakeWorkouts([demoToday()]))
    expect(
      await screen.findByRole('button', { name: /^Home basics/ }),
    ).toBeInTheDocument()
    const title = screen.getByRole('heading', { name: 'Today', level: 1 })
    const bar = title.closest('header')
    expect(bar).toHaveAttribute('data-section', 'brand')
    expect(bar).not.toHaveAttribute('data-plain')
    expect(
      within(screen.getByRole('navigation', { name: 'Planner pages' }))
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/', '/plan/calendar', '/plan/someday'])
  })

  it('stays open in the menu on the other pages of the plan', async () => {
    fakeApi(demoUser(onlyWorkouts), fakeWorkouts([]))
    renderRoute('/plan/calendar')
    expect(
      await screen.findByRole('heading', { name: 'Calendar', level: 1 }),
    ).toBeInTheDocument()
    const [side, tabs] = screen.getAllByRole('navigation', {
      name: 'Main navigation',
    })
    expect(within(side).getByRole('link', { name: 'Today' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(tabs).getByRole('link', { name: 'Today' })).toHaveAttribute(
      'data-open',
    )
  })

  it('works without a single section and offers to choose them', async () => {
    open({ enabled_sections: [] })
    expect(await screen.findByText('Work until 19:00')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Choose your sections/ }),
    ).toHaveAttribute('href', '/sections')
  })
})

describe('a workout of the plan', () => {
  it('starts from its card', async () => {
    const { calls } = open(onlyWorkouts, trains(), fakeWorkouts([demoToday()]))
    const events = userEvent.setup()
    await events.click(
      await screen.findByRole('button', { name: /^Home basics/ }),
    )
    await events.click(await screen.findByRole('button', { name: 'Start' }))
    const dialog = within(
      (await screen.findAllByRole('dialog', { name: 'Home basics' })).at(-1)!,
    )
    expect(calls.some((call) => call.method === 'POST')).toBe(false)
    await events.click(dialog.getByRole('button', { name: 'Start' }))
    expect(await screen.findByText('0 / 5')).toBeInTheDocument()
  })

  it('is skipped with a reason, and that can be taken back', async () => {
    const workout = demoToday()
    const { calls } = open(
      onlyWorkouts,
      trains(),
      fakeCalendar([
        demoEntry(CALENDAR_TODAY, 'planned', {
          program_id: workout.program_id,
        }),
      ]),
      fakeWorkouts([workout]),
    )
    const events = userEvent.setup()
    await events.click(
      await screen.findByRole('button', { name: /^Home basics/ }),
    )
    await events.click(await screen.findByRole('button', { name: 'Skip' }))
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Why skip it?' }),
    )
    await events.click(dialog.getByRole('button', { name: /^I can’t/ }))
    expect(await screen.findByText('Workout skipped')).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() =>
      expect(
        calls
          .filter((call) => call.path === '/api/v1/sessions/bulk-status')
          .map((call) => call.body),
      ).toEqual(
        ['skipped_unable', null].map((status) => ({
          from: CALENDAR_TODAY,
          to: CALENDAR_TODAY,
          program_id: workout.program_id,
          status,
        })),
      ),
    )
  })
})

describe('what the plan does not hold', () => {
  it('is a workout that goes on, the weight and a film, in this order', async () => {
    const routine = demoRoutineToday()
    const session = newSession('00000000-0000-4000-9000-0000000000aa', routine)
    open(
      everything,
      cinema(),
      fakeWeights([yesterday]),
      fakeWorkouts([demoToday(), { ...routine, session }]),
    )
    expect(await also()).toEqual([
      'Morning routine0 of 3 sets complete',
      'Log weightLast recorded yesterday',
      'Keep watching?Rivers · Season 1 · Episode 3',
    ])
    expect(
      screen.getByRole('link', { name: /Morning routine/ }),
    ).toHaveAttribute('href', `/workouts/sessions/${session.id}`)
  })

  it('is no film on an evening that has one', async () => {
    open(
      { enabled_sections: ['watchlist'] },
      fakePlans(
        demoPlan({
          items: [
            demoItem('Seas', {
              source_section: 'watchlist',
              day: '2026-12-25',
              start: '21:00',
            }),
          ],
        }),
      ),
      cinema(),
    )
    expect(await screen.findByText('Seas')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByText('Keep watching?')).not.toBeInTheDocument(),
    )
  })

  it('takes the weight and leaves', async () => {
    const { calls } = open(
      { enabled_sections: ['health'] },
      fakeWeights([yesterday]),
    )
    const events = userEvent.setup()
    await events.click(
      await screen.findByRole('button', { name: /^Log weight/ }),
    )
    const field = await screen.findByLabelText('Weight, kg')
    await events.type(field, '700{Enter}')
    expect(
      await screen.findByText('Enter a weight from 20 to 500 kg.'),
    ).toBeInTheDocument()
    await events.clear(field)
    await events.type(field, '71,2{Enter}')
    expect(await screen.findByText('Weight saved')).toBeInTheDocument()
    expect(calls.find((call) => call.method === 'PUT')).toMatchObject({
      path: '/api/v1/body-weights/2026-03-04',
      body: { weight_kg: 71.2 },
    })
    await waitFor(() =>
      expect(screen.queryByText('Also today')).not.toBeInTheDocument(),
    )
  })

  it('is never the weight without the Health section', async () => {
    const { calls } = open(
      onlyWorkouts,
      fakeWeights([yesterday]),
      fakeWorkouts([]),
    )
    expect(await screen.findByText('Work until 19:00')).toBeInTheDocument()
    expect(calls.some(({ path }) => path.includes('body-weight'))).toBe(false)
  })

  it('opens what the member is watching', async () => {
    const movies = demoWatchlist('Movies', { title_counts: counts })
    const { calls } = open(
      { enabled_sections: ['watchlist'] },
      fakeWatchlists([weekend, movies], {
        titles: [
          rivers,
          demoTitle(movies.id, 'Seas', {
            status: 'now',
            updated_at: '2026-02-01T00:00:00Z',
          }),
        ],
      }),
    )
    const events = userEvent.setup()
    // A series goes before a movie, whatever was changed last.
    await events.click(
      await screen.findByRole('button', { name: /Keep watching\?.*Rivers/ }),
    )
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Watching' }),
    )
    expect(await dialog.findByText('Seas')).toBeInTheDocument()
    await events.click(await dialog.findByText('Rivers'))
    await events.click(
      await screen.findByRole('button', { name: '+1 episode' }),
    )
    const undo = await screen.findByRole('button', { name: 'Undo' })
    await waitFor(() => expect(undo).toBeEnabled())
    await events.click(undo)
    await waitFor(() =>
      expect(
        calls
          .filter((call) => call.method === 'PATCH')
          .map((call) => call.body),
      ).toEqual([
        { season: 1, episode: 4 },
        { season: 1, episode: 3 },
      ]),
    )
  })
})

describe('an invitation to a watchlist', () => {
  const invitation = demoInvitation()
  const film = () =>
    fakeWatchlists([weekend], { titles: [rivers], invitations: [invitation] })
  const row = () =>
    screen.findByRole('button', { name: /^Watchlist invitation/ })
  const noRow = () =>
    waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /^Watchlist invitation/ }),
      ).not.toBeInTheDocument(),
    )

  it('stands over the plan, and joining says so', async () => {
    const events = userEvent.setup()
    const { calls } = open(everything, film(), fakeWeights(), trains())
    const waiting = await row()
    const planned = await screen.findByRole('button', { name: /^Home basics/ })
    expect(
      waiting.compareDocumentPosition(planned) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    await events.click(waiting)
    const dialog = await screen.findByRole('dialog', { name: 'Movie night' })
    expect(dialog).toHaveTextContent('Demo Friend invites you to a watchlist')
    expect(dialog).toHaveTextContent('Members will see your name')
    await events.click(within(dialog).getByRole('button', { name: 'Join' }))
    expect(await screen.findByText('You joined Movie night')).toBeVisible()
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    await noRow()
    // The profile is read again: joining enabled the watchlist section.
    expect(
      calls.filter((call) => call.path === '/api/v1/auth/me').length,
    ).toBeGreaterThan(1)
  })

  it('stays when closed and leaves when declined', async () => {
    const events = userEvent.setup()
    const { calls } = open(everything, film(), fakeWeights(), fakeWorkouts([]))
    await events.click(await row())
    await events.click(await screen.findByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await events.click(await row())
    await events.click(await screen.findByRole('button', { name: 'Decline' }))
    expect(await screen.findByText('Invitation declined')).toBeVisible()
    await noRow()
    expect(calls.filter(({ method }) => method === 'POST')).toEqual([
      expect.objectContaining({
        path: `/api/v1/invitations/${invitation.id}/decline`,
      }),
    ])
  })

  it('is there also when Watchlists or every section is turned off', async () => {
    for (const sections of [onlyWorkouts, { enabled_sections: [] }]) {
      const { unmount } = open(sections, film(), fakeWorkouts([]))
      expect(await row()).toBeInTheDocument()
      unmount()
    }
  })

  it('explains one that has ended meanwhile', async () => {
    const events = userEvent.setup()
    let ended = false
    open(
      onlyWorkouts,
      ({ method, path }) => {
        if (!path.startsWith('/api/v1/invitations')) return undefined
        if (method === 'POST') {
          ended = true
          return json(404, { error: { code: 'invitation_not_found' } })
        }
        const items = ended ? [] : [invitation]
        return json(200, { total: items.length, limit: 1, offset: 0, items })
      },
      fakeWorkouts([]),
    )
    await events.click(await row())
    await events.click(await screen.findByRole('button', { name: 'Join' }))
    const dialog = await screen.findByRole('dialog', {
      name: 'This invitation has ended',
    })
    await events.click(within(dialog).getByRole('button', { name: 'Got it' }))
    await noRow()
  })

  it('waits for the network', async () => {
    open(onlyWorkouts, film(), fakeWorkouts([demoToday()]))
    await row()
    onlineManager.setOnline(false)
    await noRow()
  })
})

it('offers to set up the chosen sections after the first run', async () => {
  const user = demoUser({
    ...everything,
    completed_section_setups: ['watchlist'],
  })
  markFirstVisit(user.id)
  open(user, fakeWorkouts([demoToday()]))
  expect(
    await screen.findByRole('heading', { name: 'Where shall we start?' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Set up workouts/ })).toHaveAttribute(
    'href',
    '/workouts',
  )
  expect(screen.getByRole('link', { name: /Set up health/ })).toHaveAttribute(
    'href',
    '/health',
  )
  expect(screen.queryByText('Set up watchlists')).not.toBeInTheDocument()
})

it('leads to the saved workouts when the rest needs a network', async () => {
  fakeApi(demoUser(both))
  onlineManager.setOnline(false)
  const saved = testQueryClient()
  saved.setQueryData(getGetCurrentUserQueryKey(), demoUser(both))
  saved.setQueryData(getGetWorkoutsTodayQueryKey(), {
    date: CALENDAR_TODAY,
    programs: [demoToday({ scheduled: false })],
  })
  renderRoute('/', saved)
  expect(
    await screen.findByText('Saved sessions are available in Workouts.'),
  ).toBeInTheDocument()
  const page = within(screen.getByRole('main'))
  expect(page.getByRole('link', { name: 'Workouts' })).toHaveAttribute(
    'href',
    '/workouts',
  )
})

describe('when something does not load', () => {
  const broken =
    (path: string, state: { ok: boolean }): FakeRoutes =>
    (request) =>
      !state.ok && request.path.startsWith(path)
        ? json(503, { error: { code: 'internal_error' } })
        : undefined

  it('keeps the rest when the plan is missing, and loads it again', async () => {
    const state = { ok: false }
    open(
      { enabled_sections: ['watchlist'] },
      broken('/api/v1/plan', state),
      cinema(),
    )
    const events = userEvent.setup()
    const retry = await screen.findByRole('button', { name: 'Try again' })
    expect(await also()).toEqual([
      'Keep watching?Rivers · Season 1 · Episode 3',
    ])
    state.ok = true
    await events.click(retry)
    expect(await screen.findByText('Work until 19:00')).toBeInTheDocument()
  })

  it('shows the plan when a section is missing', async () => {
    open(both, broken('/api/v1/watchlists', { ok: false }), fakeWorkouts([]))
    expect(await screen.findByText('Work until 19:00')).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Some tasks did not load.',
    )
  })
})
