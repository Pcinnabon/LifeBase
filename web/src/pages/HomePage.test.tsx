import { onlineManager } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getGetCurrentUserQueryKey,
  getGetWorkoutsTodayQueryKey,
  type PlanItemResponse,
  type UserResponse,
} from '@/api/generated'
import { hideToast } from '@/components/toastStore'
import { SECTIONS } from '@/sections'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import { CALENDAR_TODAY, demoEntry, fakeCalendar } from '@/test/fakeCalendar'
import { fakeExpenses } from '@/test/fakeExpenses'
import { demoItem, demoPlan, fakePlans, PLAN_TODAY } from '@/test/fakePlans'
import { combine } from '@/test/fakePrograms'
import { demoReminder, demoWaiting, fakeReminders } from '@/test/fakeReminders'
import { demoTitle } from '@/test/fakeTitles'
import {
  demoInvitation,
  demoWatchlist,
  fakeWatchlists,
} from '@/test/fakeWatchlists'
import { fakeWeights } from '@/test/fakeWeights'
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
const watching = demoWaiting('watchlist.watching')
/** Something is started, and today's weight is not recorded yet. */
const remind = () => fakeReminders([watching, demoReminder()])
const yesterday = { date: '2026-03-03', weight_kg: 72.4 }

/** The titles of the rows under the main task. */
const rows = () =>
  [...document.querySelectorAll('[data-slot="block"] :is(button, a)')]
    .map((row) => row.textContent)
    // Without the buttons at their end, which have only a picture.
    .filter(Boolean)

describe('the main task', () => {
  it('is the first workout in the member’s order, then come the other tasks', async () => {
    const priority = demoToday({ name: 'Priority', program_id: 'priority' })
    open(
      { ...everything, workout_program_order: ['priority'] },
      cinema(),
      remind(),
      fakeWeights([yesterday]),
      fakeWorkouts([
        demoToday({ name: 'Other' }),
        priority,
        demoRoutineToday(),
      ]),
    )
    expect(
      await screen.findByRole('heading', { name: 'Upper body A' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Priority')).toBeInTheDocument()
    expect(
      screen.getByText('3 exercises · 5 sets · 20 min'),
    ).toBeInTheDocument()
    await waitFor(() =>
      // At most two more, the routine first, then the reminders.
      expect(rows()).toEqual([
        'Morning routine3 exercises · 3 sets · 20 min',
        'Log weightLast recorded yesterday',
        'Keep watching?Rivers · Season 1 · Episode 3',
      ]),
    )
    expect(screen.queryByText(/Other/)).not.toBeInTheDocument()
  })

  it('is the routine when the member has put it first', async () => {
    const routine = demoRoutineToday()
    const program = demoToday()
    open(
      {
        ...onlyWorkouts,
        workout_program_order: [routine.program_id, program.program_id],
      },
      fakeWorkouts([program, routine]),
      fakeWeights(),
    )
    expect(
      await screen.findByRole('heading', { name: 'Morning routine' }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(rows()).toEqual([
        'Home basicsUpper body A · 3 exercises · 5 sets · 20 min',
      ]),
    )
  })

  it('is a started workout, also when it is a routine', async () => {
    const routine = demoRoutineToday()
    const session = newSession('00000000-0000-4000-9000-0000000000aa', routine)
    open(
      onlyWorkouts,
      fakeWorkouts([demoToday(), { ...routine, session }]),
      fakeWeights(),
    )
    expect(
      await screen.findByRole('heading', { name: 'Morning routine' }),
    ).toBeInTheDocument()
    expect(screen.getByText('0 of 3 sets complete')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute(
      'href',
      `/workouts/sessions/${session.id}`,
    )
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull()
    await waitFor(() =>
      expect(rows()).toEqual([
        'Home basicsUpper body A · 3 exercises · 5 sets · 20 min',
      ]),
    )
    // A row asks before it starts.
    await userEvent.click(screen.getByRole('button', { name: /Home basics/ }))
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Home basics' }),
    )
    expect(
      dialog.getByText('Upper body A · 3 exercises · 5 sets · 20 min'),
    ).toBeInTheDocument()
    await userEvent.click(dialog.getByRole('button', { name: 'Start' }))
    expect(await screen.findByText('0 / 5')).toBeInTheDocument()
  })

  it('is the weight when nothing is trained today', async () => {
    const { calls } = open(
      everything,
      cinema(),
      remind(),
      fakeWeights([yesterday]),
      fakeWorkouts([demoToday({ scheduled: false })]),
    )
    const events = userEvent.setup()
    expect(
      await screen.findByRole('heading', { name: 'Log weight' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Last recorded yesterday')).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Log weight' }))
    const field = await screen.findByLabelText('Weight, kg')
    // The last one to compare with.
    expect(await screen.findByText('Yesterday · 72.4 kg')).toBeInTheDocument()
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
    // The film takes its place.
    expect(
      await screen.findByRole('heading', { name: 'Rivers' }),
    ).toBeInTheDocument()
  })

  it('is the weight also before the first record', async () => {
    open(
      { enabled_sections: ['health'] },
      fakeReminders([demoReminder()], { 'health.weight': { last_on: null } }),
      fakeWeights(),
    )
    expect(
      await screen.findByRole('heading', { name: 'Log weight' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('No weight recorded yet'),
    ).toBeInTheDocument()
  })

  it.each(SECTIONS)(
    'leads to its section by the line over it: $id',
    async ({ id, path }) => {
      const kinds = {
        health: 'health.weight',
        expenses: 'expenses.statement',
        workouts: null,
        storage: 'storage.low',
        personal: 'personal.asked',
        watchlist: 'watchlist.watching',
      }
      const kind = kinds[id]
      const reminder =
        kind && (id === 'watchlist' ? watching : demoReminder(kind))
      const { router } = open(
        { enabled_sections: [id] },
        fakeReminders(reminder ? [reminder] : []),
        fakeWorkouts([demoToday()]),
        cinema(),
        fakeWeights(),
        fakeExpenses(),
      )
      const events = userEvent.setup()
      const hero = await waitFor(() => {
        const found = document.querySelector<HTMLElement>('[data-hero]')
        expect(found).not.toBeNull()
        return within(found!)
      })
      const [line] = hero.getAllByRole('link')
      expect(line).toHaveAttribute('href', path)
      await events.click(line)
      await waitFor(() => expect(router.state.location.pathname).toBe(path))
    },
  )

  it('is never the weight without the Health section', async () => {
    const { calls } = open(
      onlyWorkouts,
      remind(),
      fakeWeights([yesterday]),
      fakeWorkouts([demoToday({ scheduled: false })]),
    )
    expect(
      await screen.findByText('Nothing planned for tomorrow yet.'),
    ).toBeInTheDocument()
    expect(calls.some(({ path }) => path.includes('body-weight'))).toBe(false)
  })

  it('is what the member is watching when there is nothing else', async () => {
    const movies = demoWatchlist('Movies', { title_counts: counts })
    const { calls } = open(
      { enabled_sections: ['watchlist'] },
      remind(),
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
    expect(
      await screen.findByRole('heading', { name: 'Rivers' }),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Open Watching' }))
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
  const invited = 'Watchlist invitationDemo Friend · Movie night'

  it('is the first row under a workout, and joining says so', async () => {
    const events = userEvent.setup()
    const { calls } = open(
      everything,
      film(),
      remind(),
      fakeWeights([yesterday]),
      fakeWorkouts([demoToday()]),
    )
    await waitFor(() =>
      expect(rows()).toEqual([
        invited,
        'Log weightLast recorded yesterday',
        'Keep watching?Rivers · Season 1 · Episode 3',
      ]),
    )
    await events.click(screen.getByRole('button', { name: /invitation/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Movie night' })
    expect(dialog).toHaveTextContent('Demo Friend invites you to a watchlist')
    expect(dialog).toHaveTextContent('Members will see your name')
    await events.click(within(dialog).getByRole('button', { name: 'Join' }))
    expect(await screen.findByText('You joined Movie night')).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(rows()).not.toContain(invited))
    // The profile is read again: joining enabled the watchlist section.
    expect(
      calls.filter((call) => call.path === '/api/v1/auth/me').length,
    ).toBeGreaterThan(1)
  })

  it('is the main task without a workout; closing leaves it, declining does not', async () => {
    const events = userEvent.setup()
    const { calls } = open(
      everything,
      film(),
      remind(),
      fakeWeights([yesterday]),
      fakeWorkouts([]),
    )
    expect(
      await screen.findByRole('heading', { name: 'Movie night' }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(rows()).toEqual([
        'Log weightLast recorded yesterday',
        'Keep watching?Rivers · Season 1 · Episode 3',
      ]),
    )
    await events.click(screen.getByRole('button', { name: 'Review' }))
    await events.click(await screen.findByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await events.click(screen.getByRole('button', { name: 'Review' }))
    await events.click(await screen.findByRole('button', { name: 'Decline' }))
    expect(await screen.findByText('Invitation declined')).toBeVisible()
    expect(
      screen.queryByRole('heading', { name: 'Movie night' }),
    ).not.toBeInTheDocument()
    expect(calls.filter(({ method }) => method === 'POST')).toEqual([
      expect.objectContaining({
        path: `/api/v1/invitations/${invitation.id}/decline`,
      }),
    ])
  })

  it('is there also when Watchlists or every section is turned off', async () => {
    for (const sections of [onlyWorkouts, { enabled_sections: [] }]) {
      const { unmount } = open(sections, film(), fakeWorkouts([]))
      expect(
        await screen.findByRole('heading', { name: 'Movie night' }),
      ).toBeInTheDocument()
      // The section it is about cannot be opened yet.
      expect(
        screen.queryByRole('link', { name: /^Watchlist invitation/ }),
      ).not.toBeInTheDocument()
      expect(screen.getByText('Watchlist invitation')).toBeInTheDocument()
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
    await events.click(await screen.findByRole('button', { name: 'Review' }))
    await events.click(await screen.findByRole('button', { name: 'Join' }))
    const dialog = await screen.findByRole('dialog', {
      name: 'This invitation has ended',
    })
    await events.click(within(dialog).getByRole('button', { name: 'Got it' }))
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Movie night' }),
      ).not.toBeInTheDocument(),
    )
  })

  it('waits for the network', async () => {
    open(onlyWorkouts, film(), fakeWorkouts([demoToday()]))
    await waitFor(() => expect(rows()).toEqual([invited]))
    onlineManager.setOnline(false)
    await waitFor(() => expect(rows()).toEqual([]))
  })
})

it('asks for the full or the short version before starting', async () => {
  const { calls } = open(onlyWorkouts, fakeWorkouts([demoRoutineToday()]))
  const events = userEvent.setup()
  expect(await screen.findByText('Every day')).toBeInTheDocument()
  await events.click(screen.getByRole('button', { name: 'Start' }))
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Morning routine' }),
  )
  expect(calls.some((call) => call.method === 'POST')).toBe(false)
  await events.click(
    dialog.getByRole('button', { name: 'Short version · 5 min' }),
  )
  expect(await screen.findByText('0 / 1')).toBeInTheDocument()
  expect(calls.find((call) => call.method === 'POST')?.body).toMatchObject({
    workout_index: 0,
    variant_index: 1,
  })
})

it('skips a workout with a reason and takes it back', async () => {
  const workout = demoToday()
  const { calls } = open(
    onlyWorkouts,
    fakeCalendar([
      demoEntry(CALENDAR_TODAY, 'planned', { program_id: workout.program_id }),
    ]),
    fakeWorkouts([workout]),
    fakeWeights(),
  )
  const events = userEvent.setup()
  const [skip] = await screen.findAllByRole('button', { name: 'Skip' })
  await events.click(skip)
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Why skip it?' }),
  )
  await events.click(dialog.getByRole('button', { name: /^I can’t/ }))
  expect(await screen.findByText('All done for today')).toBeInTheDocument()
  expect(screen.getByText('Workout skipped')).toBeInTheDocument()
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
  expect(
    await screen.findByRole('heading', { name: 'Upper body A' }),
  ).toBeInTheDocument()
})

describe('a day without tasks', () => {
  it('says what comes tomorrow, in the member’s order', async () => {
    const rest = { scheduled: false, next_date: '2026-03-05' }
    open(
      { ...onlyWorkouts, workout_program_order: ['balance'] },
      fakeWorkouts([
        demoToday(rest),
        demoToday({ ...rest, name: 'Balance', program_id: 'balance' }),
        demoToday({ scheduled: false, name: 'Later', program_id: 'later' }),
      ]),
      fakeWeights(),
    )
    expect(await screen.findByText('Time to relax.')).toBeInTheDocument()
    expect(
      screen.getAllByRole('listitem').map((row) => row.textContent),
    ).toEqual(['1Balance', '2Home basics'])
  })

  it('says that tomorrow is free', async () => {
    open(
      onlyWorkouts,
      fakeWorkouts([demoToday({ scheduled: false })]),
      fakeWeights(),
    )
    expect(
      await screen.findByText('Nothing planned for tomorrow yet.'),
    ).toBeInTheDocument()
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

describe('the plan of the day', () => {
  const at = (title: string, changes: Partial<PlanItemResponse>) =>
    demoItem(title, { day: PLAN_TODAY, ...changes })
  const ofSection = (
    source_section: PlanItemResponse['source_section'],
    source_ref: string,
  ): Partial<PlanItemResponse> => ({
    source_section,
    source_ref,
    completion: 'section',
    link: `/${source_section}`,
  })

  function openAt(
    clock: string,
    items: PlanItemResponse[],
    user: Partial<UserResponse>,
    ...routes: FakeRoutes[]
  ) {
    vi.useFakeTimers({
      now: new Date(`${PLAN_TODAY}T${clock}:00Z`),
      toFake: ['Date'],
    })
    return open(
      { timezone: 'UTC', ...user },
      fakePlans(demoPlan({ items, now: () => clock })),
      ...routes,
    )
  }
  afterEach(() => vi.useRealTimers())

  it('leads with what goes on, and the workout is a row under it', async () => {
    const { calls } = openAt(
      '20:10',
      [
        at('Dinner', { start: '20:00', duration_min: 45 }),
        at('Oven', { start: '20:20', kind: 'reminder' }),
        at('Home basics', ofSection('workouts', 'demo:day')),
      ],
      onlyWorkouts,
      fakeWorkouts([demoToday({ program_id: 'demo' })]),
      fakeWeights(),
    )
    expect(
      await screen.findByRole('heading', { name: 'Dinner' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Now, until 20:45')).toBeInTheDocument()
    expect(screen.getByText(/Then at 20:20: Oven$/)).toBeInTheDocument()
    expect(rows()).toEqual([
      'Home basicsUpper body A · 3 exercises · 5 sets · 20 min',
    ])

    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(
      await screen.findByRole('heading', { name: 'Oven' }),
    ).toBeInTheDocument()
    expect(screen.getByText('In 10 minutes')).toBeInTheDocument()
    expect(calls.some(({ path }) => path.endsWith('/done'))).toBe(true)
  })

  it('leads with the workout itself when its hour comes', async () => {
    openAt(
      '18:50',
      [
        at('Taxes', { importance: 'high' }),
        at('Home basics', {
          ...ofSection('workouts', 'demo:day'),
          start: '19:00',
        }),
      ],
      onlyWorkouts,
      fakeWorkouts([demoToday({ program_id: 'demo' })]),
      fakeWeights(),
    )
    expect(
      await screen.findByRole('heading', { name: 'Upper body A' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('In 10 minutes · 3 exercises · 5 sets · 20 min'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument()
  })

  it.each([
    ['Morning routine', ['routine', 'demo']],
    ['Upper body A', ['demo', 'routine']],
  ])('leads with %s when it is first on the list', async (title, order) => {
    openAt(
      '10:00',
      [
        at('Water the plants', {}),
        at('Home basics', ofSection('workouts', 'demo:day')),
        at('Morning routine', ofSection('workouts', 'routine:day')),
      ],
      { ...onlyWorkouts, workout_program_order: order },
      fakeWorkouts([
        demoToday({ program_id: 'demo' }),
        demoRoutineToday({ program_id: 'routine' }),
      ]),
      fakeWeights(),
    )
    expect(
      await screen.findByRole('heading', { name: title }),
    ).toBeInTheDocument()
    expect(rows()).toHaveLength(1)
  })

  it('leaves a workout that has begun in its place', async () => {
    const program = demoToday({ program_id: 'demo' })
    const session = newSession('00000000-0000-4000-9000-0000000000aa', program)
    openAt(
      '20:10',
      [at('Dinner', { start: '20:00', duration_min: 45 })],
      onlyWorkouts,
      fakeWorkouts([{ ...program, session }]),
      fakeWeights(),
    )
    expect(
      await screen.findByRole('link', { name: 'Continue' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Dinner')).toBeNull()
  })

  it('says that nothing else is waiting under the only task', async () => {
    openAt(
      '20:10',
      [at('Plants', {}), at('Exercises', { status: 'done' })],
      onlyWorkouts,
      fakeWorkouts([]),
    )
    expect(
      await screen.findByRole('heading', { name: 'Nothing else is waiting' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Plants' })).toBeInTheDocument()
  })

  it('does not say it while the plan has more to do', async () => {
    openAt(
      '20:10',
      [at('Plants', {}), at('Statement', {})],
      onlyWorkouts,
      fakeWorkouts([]),
    )
    expect(
      await screen.findByRole('heading', { name: 'Plants' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Nothing else is waiting' }),
    ).toBeNull()
  })

  it('does not show a reminder twice', async () => {
    const weight = ofSection('health', `health.weight:${PLAN_TODAY}`)
    const reminders = fakeReminders([demoReminder(), watching])
    openAt(
      '20:10',
      [at('Log your weight', weight), at('Plants', {})],
      everything,
      reminders,
      cinema(),
      fakeWeights([yesterday]),
      fakeWorkouts([]),
    )
    // Without an hour it stays among the reminders.
    expect(
      await screen.findByRole('heading', { name: 'Plants' }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getAllByText('Log weight')).toHaveLength(1),
    )
  })

  it('gives a reminder with an hour the whole of its buttons', async () => {
    openAt(
      '20:10',
      [
        at('Log your weight', {
          ...ofSection('health', `health.weight:${PLAN_TODAY}`),
          start: '20:15',
        }),
      ],
      everything,
      fakeReminders([demoReminder()]),
      cinema(),
      fakeWeights([yesterday]),
      fakeWorkouts([]),
    )
    expect(
      await screen.findByRole('heading', { name: 'Log weight' }),
    ).toBeInTheDocument()
    expect(rows()).toEqual([])
  })

  it('leads with an errand and does not remind of it below', async () => {
    const call = '00000000-0000-4000-9000-0000000000c1'
    openAt(
      '20:10',
      [
        at('Call the garage', {
          importance: 'high',
          source_ref: `errand:${call}`,
        }),
        at('Pick up a parcel', {
          importance: 'high',
          start: '20:00',
          mine: false,
          handover: 'given',
        }),
      ],
      onlyWorkouts,
      fakeReminders([demoReminder('personal.errand')], {
        'personal.errand': {
          ref: `errand:${call}`,
          title: 'Call the garage',
        },
      }),
      fakeWorkouts([]),
      fakeWeights(),
    )
    // One a friend only asks for waits for an answer, and does not lead the day.
    expect(
      await screen.findByRole('heading', { name: 'Call the garage' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument()
    expect(screen.getAllByText('Call the garage')).toHaveLength(1)
    expect(rows()).toEqual([])
  })

  it('opens an item of another section where it is done', async () => {
    openAt(
      '20:10',
      [
        at('Cook: Omelette', {
          ...ofSection('storage', 'meal:1:day'),
          link: '/storage/menu',
          start: '20:00',
        }),
      ],
      onlyWorkouts,
      fakeWorkouts([]),
      fakeWeights(),
    )
    expect(await screen.findByRole('link', { name: 'Open' })).toHaveAttribute(
      'href',
      '/storage/menu',
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'What to do with “Cook: Omelette”' }),
    )
    expect(
      await screen.findByRole('button', { name: /Later today/ }),
    ).toBeInTheDocument()
  })

  it('opens from the bar also when nothing is planned', async () => {
    const { router } = open(onlyWorkouts, fakeWorkouts([]), fakeWeights())
    const link = await screen.findByRole('link', { name: 'Plan of the day' })
    expect(await screen.findByText('All done for today')).toBeVisible()
    await userEvent.click(link)
    expect(router.state.location.pathname).toBe('/plan')
  })
})

describe('when something does not load', () => {
  const broken =
    (path: string, state: { ok: boolean }): FakeRoutes =>
    (request) =>
      !state.ok && request.path.startsWith(path)
        ? json(503, { error: { code: 'internal_error' } })
        : undefined

  it('offers to try again', async () => {
    const state = { ok: false }
    open(
      { enabled_sections: ['watchlist'] },
      broken('/api/v1/watchlists', state),
      remind(),
      cinema(),
    )
    const events = userEvent.setup()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load tasks',
    )
    state.ok = true
    await events.click(screen.getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByRole('heading', { name: 'Rivers' }),
    ).toBeInTheDocument()
  })

  it('shows the tasks that did load', async () => {
    open(
      both,
      broken('/api/v1/watchlists', { ok: false }),
      remind(),
      fakeWorkouts([demoToday()]),
      fakeWeights(),
    )
    expect(
      await screen.findByRole('heading', { name: 'Upper body A' }),
    ).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Some tasks did not load.',
    )
    // Without the film itself there is nothing to open.
    expect(screen.queryByText('Keep watching?')).not.toBeInTheDocument()
  })

  it('goes on without a title that did not load', async () => {
    open(
      everything,
      broken('/api/v1/titles', { ok: false }),
      cinema(),
      fakeReminders([
        { ...watching, importance: 'high' },
        demoReminder('health.weight', { importance: 'low' }),
      ]),
      fakeWeights([yesterday]),
      fakeWorkouts([demoToday({ scheduled: false })]),
    )
    expect(
      await screen.findByRole('heading', { name: 'Log weight' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Keep watching?')).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Some tasks did not load.',
    )
  })
})
