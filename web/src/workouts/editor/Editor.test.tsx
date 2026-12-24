import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProgramDocument, ProgramResponse } from '@/api/generated'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import {
  combine,
  demoProgram,
  demoRoutine,
  fakePrograms,
} from '@/test/fakePrograms'
import { fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'
import { swipe } from '@/test/swipe'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function open(
  programs: ProgramResponse[],
  path = `/workouts/programs/${programs[0]?.id}/edit`,
  ...routes: FakeRoutes[]
) {
  const calls = fakeApi(
    demoUser(),
    combine(...routes, fakePrograms(programs), fakeWorkouts([])),
  )
  return { calls, events: userEvent.setup(), ...renderRoute(path) }
}

type Events = ReturnType<typeof userEvent.setup>

const dialog = async (name: string) =>
  within(await screen.findByRole('dialog', { name }))
const press = async (events: Events, name: string | RegExp) =>
  events.click(await screen.findByRole('button', { name }))

function savedDocument(calls: ReturnType<typeof fakeApi>): ProgramDocument {
  const call = calls.findLast(({ method }) =>
    ['PATCH', 'POST'].includes(method),
  )
  if (!call) throw new Error('nothing was saved')
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- what the editor sent
  return (call.body as { document: ProgramDocument }).document
}

const routine = () => demoProgram({ document: demoRoutine() })

describe('a program from scratch', () => {
  it('needs a name, an exercise and its days', async () => {
    const { calls, events, router } = open([], '/workouts/new/edit')
    const name = await screen.findByLabelText('Name')
    expect(
      screen.queryByRole('button', { name: 'Save' }),
    ).not.toBeInTheDocument()
    await events.type(name, 'Evening walk')
    await press(events, 'Save')
    expect(await screen.findByText('Not saved')).toBeInTheDocument()
    expect(screen.getByText('Add an exercise.')).toBeInTheDocument()

    await press(events, 'Add exercise')
    const sheet = await dialog('New exercise')
    const done = sheet.getByRole('button', { name: 'Done' })
    expect(done).toBeDisabled()
    await events.type(sheet.getByLabelText('Name'), 'Walk')
    await events.click(sheet.getByRole('button', { name: 'Time' }))
    const time = sheet.getByLabelText('Time · 1')
    await events.clear(time)
    await events.type(time, '2000')
    expect(time).toHaveValue('20:00')
    await events.click(done)
    expect(
      await screen.findByRole('button', { name: /^Walk/ }),
    ).toHaveTextContent('Walk20:00')
    expect(screen.queryByText('Not saved')).not.toBeInTheDocument()

    await press(events, 'Save')
    const schedule = await dialog('Schedule')
    await events.click(schedule.getByRole('button', { name: 'Sat' }))
    await events.click(
      schedule.getByRole('button', { name: 'Add to the schedule' }),
    )
    await waitFor(() =>
      expect(router.state.location.pathname).toMatch(
        /^\/workouts\/programs\/[^/]+$/,
      ),
    )
    expect(savedDocument(calls)).toMatchObject({
      name: 'Evening walk',
      total_workouts: null,
      workouts: [
        {
          name: 'Evening walk',
          variants: [
            {
              short: false,
              stages: [
                {
                  exercises: [
                    {
                      name: 'Walk',
                      sets: [{ count: 1, duration_seconds: 1200 }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    })
  })

  it('becomes several workouts in turn', async () => {
    const { events, router } = open([], '/workouts/new/edit')
    await events.type(await screen.findByLabelText('Name'), 'Split')
    await press(events, 'Add another workout')
    // The new one opens; Back is the program again.
    expect(await screen.findByLabelText('Name of the workout')).toHaveValue(
      'Workout 2',
    )
    await act(() => router.navigate(-1))
    expect(
      await screen.findByRole('button', { name: /^Workout 1/ }),
    ).toBeInTheDocument()
    await press(events, /^Workout 2/)
    await press(events, 'Delete workout')
    const question = within(await screen.findByRole('alertdialog'))
    await events.click(question.getByRole('button', { name: 'Delete' }))
    // One workout is left: its exercises are on the page again.
    expect(
      await screen.findByRole('button', { name: 'Add another workout' }),
    ).toBeInTheDocument()
  })
})

describe('changing a program', () => {
  it('saves the changes and goes back to its page', async () => {
    const program = routine()
    const { calls, events, router } = open([program])
    await press(events, /^Squats/)
    const sheet = await dialog('Exercise')
    const reps = sheet.getByLabelText('Reps · 1')
    await events.clear(reps)
    await events.type(reps, '15-20')
    await events.click(sheet.getByRole('button', { name: 'Add set' }))
    await events.click(sheet.getByLabelText('In the short version'))
    await events.click(sheet.getByRole('button', { name: 'Done' }))
    expect(
      await screen.findByRole('button', { name: /^Squats/ }),
    ).toHaveTextContent('Squats2 × 15–20 · Also in short')
    await press(events, 'Save')
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/workouts/programs/${program.id}`,
      ),
    )
    const [{ variants }] = savedDocument(calls).workouts
    const sets = [expect.objectContaining({ count: 2, reps: 15, reps_max: 20 })]
    expect(variants[0].stages[0].exercises[1]).toMatchObject({ sets })
    expect(variants[1].stages[0].exercises).toMatchObject([
      { name: 'Neck circles' },
      { name: 'Squats', sets },
    ])
  })

  it('adds a variant, a stage and removes them again', async () => {
    const program = demoProgram()
    const { calls, events } = open([program])
    await press(events, /^Lower body/)
    await press(events, 'Add variant B')
    expect(
      await screen.findByRole('button', { name: 'Variant B', pressed: true }),
    ).toBeInTheDocument()
    await press(events, 'Add stage')
    const stage = await dialog('Stage')
    await events.type(stage.getByLabelText('Name'), 'Stretching')
    await events.click(stage.getByLabelText('Counts towards the 70%'))
    await events.click(stage.getByRole('button', { name: 'Done' }))
    const block = within(
      await screen.findByRole('region', { name: 'Stretching' }),
    )
    expect(block.getByText('Does not count')).toBeInTheDocument()
    await press(events, 'Save')
    expect(await screen.findByText('Give every stage a name.')).toBeVisible()
    await events.click(
      block.getByRole('button', { name: 'Edit stage Stretching' }),
    )
    await events.click(
      (await dialog('Stage')).getByRole('button', { name: 'Delete stage' }),
    )
    await press(events, 'Save')
    await waitFor(() =>
      expect(savedDocument(calls).workouts[1].variants).toHaveLength(2),
    )
  })

  it('stays on the page when it could not be saved', async () => {
    const program = routine()
    const { events } = open([program], undefined, ({ method }) =>
      method === 'PATCH'
        ? json(503, { error: { code: 'internal_error' } })
        : undefined,
    )
    await events.type(await screen.findByLabelText('Name'), '!')
    await press(events, 'Save')
    expect(await screen.findByText('Not saved')).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Morning routine!')
  })

  it('asks before losing the changes', async () => {
    const program = routine()
    const { calls, events, router } = open([program])
    await events.type(await screen.findByLabelText('Name'), '!')
    await events.click(screen.getByRole('link', { name: 'Back' }))
    const question = await dialog('Save changes?')
    expect(
      question.getByText('Your changes to Morning routine aren’t saved yet.'),
    ).toBeInTheDocument()
    await events.click(question.getByRole('button', { name: 'Don’t save' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/workouts/programs/${program.id}`,
      ),
    )
    expect(calls.some(({ method }) => method === 'PATCH')).toBe(false)
  })
})

describe('the exercise sheet with something typed', () => {
  async function typed() {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(400)
    const view = open([routine()])
    await press(view.events, /^Squats/)
    const sheet = await dialog('Exercise')
    await view.events.type(
      sheet.getByLabelText('Hint, shown in the workout'),
      'Slowly',
    )
    return view
  }
  const overlay = () => document.querySelector('[data-slot="dialog-overlay"]')!

  const ways: Record<
    string,
    (view: Awaited<ReturnType<typeof typed>>) => Promise<unknown>
  > = {
    Cancel: ({ events }) =>
      events.click(screen.getByRole('button', { name: 'Cancel' })),
    Escape: ({ events }) => events.keyboard('{Escape}'),
    'a tap outside': async () => {
      await Promise.resolve()
      fireEvent.pointerDown(overlay(), { button: 0, pointerType: 'mouse' })
      fireEvent.click(overlay())
    },
    'a swipe down': async () => {
      await Promise.resolve()
      swipe(screen.getByRole('heading', { name: 'Exercise' }), [
        [100, 100],
        [100, 200],
        [100, 400],
      ]).end()
    },
    'Back of the browser': ({ router }) =>
      act(async () => {
        await router.navigate(-1)
      }),
  }

  it.each(Object.keys(ways))('is not lost by %s', async (way) => {
    const view = await typed()
    await ways[way](view)
    const question = await dialog('Save changes?')
    expect(
      question.getByText('Your changes to Squats aren’t saved yet.'),
    ).toBeInTheDocument()
    // Staying keeps the sheet and every word in it.
    await view.events.keyboard('{Escape}')
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Save changes?' }),
      ).not.toBeInTheDocument(),
    )
    const sheet = await dialog('Exercise')
    expect(sheet.getByLabelText('Hint, shown in the workout')).toHaveValue(
      'Slowly',
    )
    // Asked again, and saved this time.
    await ways[way](view)
    await view.events.click(
      (await dialog('Save changes?')).getByRole('button', { name: 'Save' }),
    )
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    await press(view.events, 'Save')
    await waitFor(() =>
      expect(
        savedDocument(view.calls).workouts[0].variants[0].stages[0].exercises[1]
          .hint,
      ).toBe('Slowly'),
    )
  })

  it('closes at once without changes, and Back closes only the sheet', async () => {
    const { events, router } = open([routine()])
    await press(events, /^Squats/)
    await dialog('Exercise')
    await events.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    await press(events, /^Squats/)
    await dialog('Exercise')
    const before = router.state.location.pathname
    await act(() => router.navigate('/workouts'))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(router.state.location.pathname).toBe(before)
  })
})
