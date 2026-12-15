import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoUser, fakeApi, type FakeRoutes } from '@/test/fakeApi'
import {
  combine,
  fakePrograms,
  fakeSamplesAndWeights,
} from '@/test/fakePrograms'
import { renderRoute } from '@/test/render'

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function open(extra?: FakeRoutes) {
  const routes = combine(fakePrograms([]), fakeSamplesAndWeights())
  const calls = fakeApi(
    demoUser({ completed_section_setups: ['workouts'] }),
    extra ? combine(extra, routes) : routes,
  )
  // jsdom does not scroll.
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  const events = userEvent.setup()
  const view = renderRoute('/workouts/new')
  return { calls, events, view }
}

/** The program drafts kept in the browser. */
function drafts(): string[] {
  return Object.keys(localStorage).filter((key) =>
    key.startsWith('lifebase:program-draft:'),
  )
}

/** The body of the request that started the program. */
function sentBody(calls: ReturnType<typeof fakeApi>): unknown {
  return calls.find(
    (call) => call.method === 'POST' && call.path === '/api/v1/programs',
  )?.body
}

describe('the program editor', () => {
  it('builds a program from scratch and starts it', async () => {
    const { calls, events } = open()

    await events.click(
      await screen.findByRole('button', { name: /Build your own/ }),
    )
    expect(
      screen.getByRole('heading', { name: 'Program editor' }),
    ).toBeInTheDocument()

    // An empty program cannot go on: the missing name and exercise are marked.
    await events.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Fix the 2 marked fields to go on.',
    )
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription(
      'Fill this in.',
    )
    expect(screen.getByText('Add at least one exercise.')).toBeInTheDocument()

    await events.type(screen.getByLabelText('Name'), 'My strength')
    await events.selectOptions(screen.getByLabelText('Workouts a week'), '2')
    await events.click(screen.getByRole('button', { name: 'Add an exercise' }))
    const dialog = screen.getByRole('dialog')
    // The dialog keeps an incomplete exercise.
    await events.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(within(dialog).getByLabelText('Exercise name')).toBeInvalid()
    expect(
      within(dialog).getByText('Enter reps, seconds or a note.'),
    ).toBeInTheDocument()
    await events.type(within(dialog).getByLabelText('Exercise name'), 'Squats')
    await events.type(within(dialog).getByLabelText('Reps'), '10')
    await events.type(within(dialog).getByLabelText('Up to'), '12')
    await events.click(within(dialog).getByRole('button', { name: 'Done' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Edit the exercise “Squats”' }),
    ).toHaveTextContent('3 × 10–12')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    await events.click(screen.getByRole('button', { name: 'Next' }))
    expect(
      screen.getByRole('heading', { name: 'Days and start' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Step 3 of 3')).toBeInTheDocument()
    await events.click(
      screen.getByRole('button', { name: 'Start the program' }),
    )

    expect(
      await screen.findByRole('heading', { name: 'My strength' }),
    ).toBeInTheDocument()
    expect(sentBody(calls)).toMatchObject({
      definition: {
        name: 'My strength',
        workouts_per_week: 2,
        day_types: [
          {
            name: 'Day A',
            variants: [
              {
                exercises: [
                  {
                    name: 'Squats',
                    loads: [{ sets: 3, reps_min: 10, reps_max: 12 }],
                  },
                ],
              },
            ],
          },
        ],
      },
    })
    // A started program leaves no draft behind.
    expect(drafts()).toEqual([])
  })

  it('changes a sample before it starts', async () => {
    const { calls, events } = open()

    await events.click(
      await screen.findByRole('button', { name: /Sample at home/ }),
    )
    await events.click(
      screen.getByRole('button', {
        name: 'Change it in the editor before starting',
      }),
    )
    const name = await screen.findByLabelText('Name')
    expect(name).toHaveValue('Sample at home')
    await events.clear(name)
    await events.type(name, 'My home program')
    // A second phase copies every exercise's last load.
    await events.click(screen.getByRole('button', { name: 'Add a phase' }))
    expect(screen.getAllByLabelText('Phase name').at(-1)).toHaveValue('Phase 3')
    await events.click(screen.getByRole('button', { name: 'Next' }))
    await events.click(
      screen.getByRole('button', { name: 'Start the program' }),
    )

    await waitFor(() =>
      expect(sentBody(calls)).toMatchObject({
        definition: {
          name: 'My home program',
          phases: [
            { name: 'Learning' },
            { name: 'Building' },
            { name: 'Phase 3' },
          ],
        },
      }),
    )
  })

  it('keeps an unsaved draft in the browser', async () => {
    const first = open()
    await first.events.click(
      await screen.findByRole('button', { name: /Build your own/ }),
    )
    await first.events.type(screen.getByLabelText('Name'), 'Half done')
    first.view.unmount()

    const second = open()
    await second.events.click(
      await screen.findByRole('button', { name: /Build your own/ }),
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      /“Half done”, changed .* was not saved/,
    )
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    await second.events.click(
      screen.getByRole('button', { name: 'Go on with it' }),
    )
    expect(screen.getByLabelText('Name')).toHaveValue('Half done')
    second.view.unmount()

    const third = open()
    await third.events.click(
      await screen.findByRole('button', { name: /Build your own/ }),
    )
    await third.events.click(screen.getByRole('button', { name: 'Start over' }))
    expect(screen.getByLabelText('Name')).toHaveValue('')
    expect(drafts()).toEqual([])
  })

  it('takes the member back to the problems the API found', async () => {
    const { events } = open(({ method, path }) =>
      method === 'POST' && path === '/api/v1/programs'
        ? new Response(
            JSON.stringify({
              error: {
                code: 'validation_error',
                details: [
                  {
                    loc: ['body', 'definition', 'lifebase.program', 'name'],
                    type: 'value_error',
                  },
                ],
              },
            }),
            { status: 422, headers: { 'Content-Type': 'application/json' } },
          )
        : undefined,
    )
    await events.click(
      await screen.findByRole('button', { name: /Sample at home/ }),
    )
    await events.click(
      screen.getByRole('button', {
        name: 'Change it in the editor before starting',
      }),
    )
    await events.click(await screen.findByRole('button', { name: 'Next' }))
    await events.click(
      screen.getByRole('button', { name: 'Start the program' }),
    )

    expect(
      await screen.findByText('The server found problems in the program.'),
    ).toBeInTheDocument()
    await events.click(
      screen.getByRole('button', { name: 'Back to the editor' }),
    )
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription(
      'Check this value.',
    )
  })
})
