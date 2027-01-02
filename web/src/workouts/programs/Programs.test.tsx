import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProgramResponse, UserResponse } from '@/api/generated'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import {
  combine,
  demoDocument,
  demoProgram,
  demoRoutine,
  fakePrograms,
  fakeSamples,
} from '@/test/fakePrograms'
import { fakeStats } from '@/test/fakeStats'
import { fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'

const download = vi.fn<(name: string, text: string, type: string) => void>()
vi.mock('@/lib/download', () => ({
  downloadText: (name: string, text: string, type: string) =>
    download(name, text, type),
}))

afterEach(() => {
  vi.unstubAllGlobals()
  download.mockClear()
})

function open(
  path: string,
  programs: ProgramResponse[],
  {
    user = {},
    routes = [],
  }: {
    user?: Partial<UserResponse>
    routes?: FakeRoutes[]
  } = {},
) {
  const calls = fakeApi(
    demoUser(user),
    combine(
      ...routes,
      fakePrograms(programs),
      fakeSamples(),
      fakeWorkouts([]),
      fakeStats([]),
    ),
  )
  return { calls, events: userEvent.setup(), ...renderRoute(path) }
}

const dialog = async (name: string) =>
  within(await screen.findByRole('dialog', { name }))
const changes = (calls: ReturnType<typeof fakeApi>) =>
  calls
    .filter(({ method }) => method !== 'GET')
    .map(({ method, path, body }) => ({
      call: `${method} ${path.replace('/api/v1', '')}`,
      body,
    }))

describe('the list of activities', () => {
  it('follows the member’s order and says how far each one is', async () => {
    const program = demoProgram({
      progress: { done: 5, total: 12, number: 6, over: false },
    })
    const routine = demoProgram({
      document: demoRoutine(),
      weekdays: [1, 2, 3, 4, 5, 6, 7],
    })
    open('/workouts/programs', [program, routine], {
      user: { workout_program_order: [routine.id, program.id] },
    })
    const first = await screen.findByRole('link', { name: /^Morning routine/ })
    expect(first).toHaveTextContent('Morning routineEvery day')
    const second = screen.getByRole('link', { name: /^Home basics/ })
    expect(second).toHaveTextContent('Home basicsMon, Wed, Fri · 5 of 12')
    expect(first.compareDocumentPosition(second)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(
      screen.getByRole('link', { name: 'Order of workouts' }),
    ).toHaveAttribute('href', '/workouts/order')
  })

  it('invites to add the first one', async () => {
    const { events } = open('/workouts/programs', [])
    expect(await screen.findByText('No activities')).toBeInTheDocument()
    const main = within(screen.getByRole('main'))
    await events.click(main.getByRole('button', { name: 'Add' }))
    expect(
      await screen.findByRole('dialog', { name: 'New activity' }),
    ).toBeVisible()
  })

  it('keeps finished ones in the archive at its end', async () => {
    const archived = demoProgram({
      status: 'archived',
      archived_at: '2026-02-10T10:00:00Z',
    })
    const { calls, events, router } = open('/workouts/programs', [archived])
    await events.click(
      await screen.findByRole('button', { name: 'Archive · 1' }),
    )
    // Back from another page finds the archive open.
    expect(router.state.location.search).toBe('?archive=')
    await events.click(screen.getByRole('button', { name: /^Home basics/ }))
    const sheet = await dialog('Home basics')
    await events.click(sheet.getByRole('button', { name: 'Start over' }))
    const schedule = await dialog('Schedule')
    await events.click(schedule.getByRole('button', { name: 'Fri' }))
    await events.click(schedule.getByRole('button', { name: 'Start over' }))
    await waitFor(() =>
      expect(changes(calls)).toEqual([
        {
          call: `POST /programs/${archived.id}/restore`,
          body: {
            weekdays: [1, 3],
            start_date: expect.any(String),
            starts_over: true,
          },
        },
      ]),
    )
    expect(
      await screen.findByRole('link', { name: /^Home basics/ }),
    ).toBeInTheDocument()
  })

  it('deletes an archived one after a question', async () => {
    const archived = demoProgram({ status: 'archived' })
    const { calls, events } = open('/workouts/programs?archive', [archived])
    await events.click(
      await screen.findByRole('button', { name: /^Home basics/ }),
    )
    const sheet = await dialog('Home basics')
    await events.click(
      sheet.getByRole('button', { name: 'Delete permanently' }),
    )
    const question = within(await screen.findByRole('alertdialog'))
    expect(
      question.getByText('All records and statistics will be lost.'),
    ).toBeInTheDocument()
    await events.click(question.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('No activities')).toBeInTheDocument()
    expect(changes(calls)).toEqual([
      { call: `DELETE /programs/${archived.id}`, body: null },
    ])
  })
})

describe('the page of an activity', () => {
  it('shows what comes next in turn', async () => {
    const program = demoProgram({
      progress: { done: 5, total: 12, number: 6, over: false },
      streak: { current: 2, best: 4 },
      coming: [
        {
          date: '2026-03-06',
          workout_index: 1,
          workout_name: 'Lower body',
          variant_index: 0,
          letter_index: null,
        },
        {
          date: '2026-03-09',
          workout_index: 0,
          workout_name: 'Upper body',
          variant_index: 1,
          letter_index: 1,
        },
      ],
    })
    const { events } = open(`/workouts/programs/${program.id}`, [program])
    expect(
      await screen.findByRole('heading', { name: '5 of 12' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /^Lower body/ }),
    ).toHaveTextContent('Lower bodyMarch 6')
    expect(screen.getByRole('link', { name: /^Statistics/ })).toHaveTextContent(
      'Streak 2 · best 4',
    )
    expect(
      screen.getByRole('link', { name: /^Update with an AI assistant/ }),
    ).toHaveTextContent('From the results of 5 workouts')
    const upper = screen.getByRole('button', { name: /^Upper body/ })
    expect(upper).toHaveTextContent('March 9 · Variant B')
    await events.click(upper)
    const look = await dialog('Upper body')
    expect(look.getByText('Dumbbell row')).toBeInTheDocument()
  })

  it('shows the versions of a routine', async () => {
    const routine = demoProgram({
      document: demoRoutine(),
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      streak: { current: 3, best: 9 },
    })
    const { events } = open(`/workouts/programs/${routine.id}`, [routine])
    expect(
      await screen.findByRole('heading', { name: 'Every day' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Best: 9 workouts')).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: /^Short · 5 min/ }))
    const look = await dialog('Morning routine')
    expect(look.getByText('Neck circles')).toBeInTheDocument()
  })

  it('changes the days from today on, not in the past', async () => {
    const program = demoProgram()
    const { calls, events } = open(`/workouts/programs/${program.id}`, [
      program,
    ])
    await events.click(await screen.findByRole('button', { name: 'Schedule' }))
    const sheet = await dialog('Schedule')
    const save = sheet.getByRole('button', { name: 'Save' })
    expect(
      sheet.getByText('12 workouts take about 4 weeks.'),
    ).toBeInTheDocument()
    for (const day of ['Mon', 'Wed', 'Fri']) {
      await events.click(sheet.getByRole('button', { name: day }))
    }
    expect(sheet.getByText('Choose at least one day.')).toBeInTheDocument()
    expect(save).toBeDisabled()
    await events.click(sheet.getByRole('button', { name: 'Tue' }))
    const date = sheet.getByLabelText('In force from')
    await events.clear(date)
    await events.type(date, '2020-01-01')
    expect(
      sheet.getByText('The change can start today or later.'),
    ).toBeInTheDocument()
    expect(save).toBeDisabled()
    await events.clear(date)
    await events.type(date, '2999-01-01')
    await events.click(save)
    await waitFor(() =>
      expect(changes(calls)).toEqual([
        {
          call: `PATCH /programs/${program.id}`,
          body: { weekdays: [2], start_date: '2999-01-01' },
        },
      ]),
    )
  })

  it('downloads the program, also as it was before the new format', async () => {
    const program = demoProgram({ has_former_phases: true })
    const { events } = open(`/workouts/programs/${program.id}`, [program])
    const more = await screen.findByRole('button', { name: 'More' })
    await events.click(more)
    await events.click(
      (await dialog('Home basics')).getByRole('button', {
        name: /^DownloadJSON file/,
      }),
    )
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    await events.click(more)
    await events.click(
      (await dialog('Home basics')).getByRole('button', {
        name: /^Download the old version/,
      }),
    )
    await waitFor(() => expect(download).toHaveBeenCalledTimes(2))
    const [current, former] = download.mock.calls
    expect(current[0]).toBe('home-basics.json')
    expect(JSON.parse(current[1])).toMatchObject({ version: 2 })
    expect(JSON.parse(former[1])).toMatchObject({ version: 1 })
  })

  it('moves to the archive', async () => {
    const program = demoProgram()
    const { calls, events, router } = open(`/workouts/programs/${program.id}`, [
      program,
    ])
    await events.click(await screen.findByRole('button', { name: 'More' }))
    await events.click(
      (await dialog('Home basics')).getByRole('button', { name: /^Archive/ }),
    )
    const question = within(await screen.findByRole('alertdialog'))
    await events.click(question.getByRole('button', { name: 'Archive' }))
    expect(
      await screen.findByText('Home basics is in the archive'),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/workouts/programs')
    expect(changes(calls)).toEqual([
      { call: `POST /programs/${program.id}/archive`, body: null },
    ])
  })

  it('says that all workouts are done and repeats them', async () => {
    const program = demoProgram({
      progress: { done: 13, total: 12, number: 2, over: true },
    })
    const { calls, events } = open(`/workouts/programs/${program.id}`, [
      program,
    ])
    expect(await screen.findByText('Program finished')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '12 of 12' })).toBeVisible()
    await events.click(screen.getByRole('button', { name: 'Repeat it' }))
    expect(
      await screen.findByRole('heading', { name: '0 of 12' }),
    ).toBeInTheDocument()
    expect(changes(calls)).toEqual([
      { call: `PATCH /programs/${program.id}`, body: { starts_over: true } },
    ])
  })

  it('says when there is no such activity', async () => {
    open('/workouts/programs/nothing', [])
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load')
  })
})

describe('a ready activity', () => {
  it('is looked through, gets its days and starts', async () => {
    const { calls, events, router } = open('/workouts/new/samples', [])
    const sample = await screen.findByRole('link', { name: /^Sample at home/ })
    expect(sample).toHaveTextContent('3 days a week · 12 workouts')
    expect(
      screen.getByRole('link', { name: /^Sample stretching/ }),
    ).toHaveTextContent('Every day · No end')
    await events.click(sample)

    expect(
      await screen.findByRole('heading', { name: 'Preview' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /^Upper body/ }),
    ).toHaveTextContent('Variants A and B')
    await events.click(screen.getByRole('button', { name: 'Choose days' }))
    const sheet = await dialog('Schedule')
    expect(
      sheet
        .getAllByRole('button', { pressed: true })
        .map((day) => day.textContent),
    ).toEqual(['Mon', 'Wed', 'Fri'])
    await events.click(
      sheet.getByRole('button', { name: 'Add to the schedule' }),
    )

    // Its page, and Back does not return to the preview.
    expect(
      await screen.findByRole('heading', { name: 'Sample at home' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toMatch(
      /^\/workouts\/programs\/[^/]+$/,
    )
    expect(changes(calls)).toEqual([
      {
        call: 'POST /programs',
        body: {
          document: demoDocument({ name: 'Sample at home' }),
          weekdays: [1, 3, 5],
          start_date: expect.any(String),
        },
      },
    ])
  })

  it('says why it could not be added', async () => {
    const { events } = open('/workouts/new/samples', [], {
      routes: [
        ({ method, path }) =>
          method === 'POST' && path === '/api/v1/programs'
            ? json(409, { error: { code: 'too_many_programs' } })
            : undefined,
      ],
    })
    await events.click(
      await screen.findByRole('link', { name: /^Sample at home/ }),
    )
    await events.click(
      await screen.findByRole('button', { name: 'Choose days' }),
    )
    const sheet = await dialog('Schedule')
    await events.click(
      sheet.getByRole('button', { name: 'Add to the schedule' }),
    )
    expect(await sheet.findByRole('alert')).toBeInTheDocument()
  })

  it('is not found after the browser forgot it', async () => {
    open('/workouts/new/preview', [])
    expect(await screen.findByText('Nothing to show')).toBeInTheDocument()
  })
})

describe('the first visit', () => {
  const user = { completed_section_setups: [] }

  it('starts with a sample and never comes back', async () => {
    const { calls, events, router } = open('/workouts', [], { user })
    expect(
      await screen.findByRole('heading', {
        name: 'Where would you like to start?',
      }),
    ).toBeInTheDocument()
    await events.click(
      await screen.findByRole('link', { name: /^Sample stretching/ }),
    )
    await events.click(
      await screen.findByRole('button', { name: 'Choose days' }),
    )
    const sheet = await dialog('Schedule')
    await events.click(
      sheet.getByRole('button', { name: 'Add to the schedule' }),
    )
    expect(
      await screen.findByRole('heading', { name: 'Sample stretching' }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(changes(calls)).toContainEqual({
        call: 'PATCH /auth/me',
        body: { completed_section_setups: ['workouts'] },
      }),
    )
    await router.navigate('/workouts')
    expect(await screen.findByText('First activity')).toBeInTheDocument()
  })

  it('can be put off', async () => {
    const { calls, events } = open('/workouts', [], { user })
    await events.click(
      await screen.findByRole('button', { name: 'Set up later' }),
    )
    expect(await screen.findByText('First activity')).toBeInTheDocument()
    expect(changes(calls)).toEqual([
      {
        call: 'PATCH /auth/me',
        body: { completed_section_setups: ['workouts'] },
      },
    ])
  })
})
