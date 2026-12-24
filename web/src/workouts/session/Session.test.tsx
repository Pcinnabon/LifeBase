import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TodayProgram, WorkoutSessionResponse } from '@/api/generated'
import { reportConnection, reportNoConnection } from '@/api/connection'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import {
  combine,
  demoProgram,
  demoRoutine,
  fakePrograms,
} from '@/test/fakePrograms'
import {
  demoRoutineToday,
  demoToday,
  fakeWorkouts,
  finishedSession,
  newSession,
} from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'

afterEach(() => {
  act(() => reportConnection())
  vi.unstubAllGlobals()
})

function open(
  item: TodayProgram = demoToday(),
  changes: Partial<WorkoutSessionResponse> = {},
  ...routes: FakeRoutes[]
) {
  const session = { ...newSession('s-1', item), ...changes }
  const document = item.name === 'Morning routine' ? demoRoutine() : undefined
  const calls = fakeApi(
    demoUser(),
    combine(
      ...routes,
      fakeWorkouts([{ ...item, session }]),
      fakePrograms([
        demoProgram({ id: item.program_id, ...(document && { document }) }),
      ]),
    ),
  )
  const view = renderRoute('/workouts/sessions/s-1')
  return { calls, events: userEvent.setup(), ...view }
}

const mark = (name: string) => screen.findByRole('button', { name })
const patches = (calls: ReturnType<typeof fakeApi>) =>
  calls.filter(({ method }) => method === 'PATCH').map(({ body }) => body)

async function tickMainPart(
  events: ReturnType<typeof userEvent.setup>,
  names: string[],
) {
  await events.click(await screen.findByRole('button', { name: /^Main part/ }))
  for (const name of names) await events.click(await mark(name))
}

describe('an open workout', () => {
  it('goes through its stages and counts only the required ones', async () => {
    const { calls, events } = open()
    expect(
      await screen.findByText('This stage does not count.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Upper body A · 1 of 12')).toBeInTheDocument()
    await events.click(await mark('Mark Arm circles'))
    expect(await mark('Mark Arm circles')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // The warm-up is done, but the workout has not moved.
    expect(screen.getByText('0 / 5')).toBeInTheDocument()
    expect(screen.getByText('4 sets to count')).toBeInTheDocument()

    await events.click(screen.getByRole('button', { name: 'Next' }))
    expect(
      screen.queryByText('This stage does not count.'),
    ).not.toBeInTheDocument()
    await events.click(await mark('Mark Push-ups, set 1'))
    await events.click(await mark('Mark Push-ups, set 2'))
    expect(await screen.findByText('2 / 5')).toBeInTheDocument()
    await events.click(await mark('Mark Push-ups, set 2'))
    expect(await screen.findByText('1 / 5')).toBeInTheDocument()
    expect(
      calls.filter(({ method }) => method === 'PUT').map(({ body }) => body),
    ).toEqual([
      { sets: [{ stage: 0, exercise: 0, set: 0, done: true }] },
      { sets: [{ stage: 1, exercise: 0, set: 0, done: true }] },
      { sets: [{ stage: 1, exercise: 0, set: 1, done: true }] },
      { sets: [{ stage: 1, exercise: 0, set: 1, done: false }] },
    ])
  })

  it('keeps the way on in the last block of rows', async () => {
    const { events } = open()
    const next = await screen.findByRole('button', { name: 'Next' })
    const block = next.closest<HTMLElement>('[data-slot=block]')!
    expect(
      within(block).getByRole('button', { name: 'Mark Arm circles' }),
    ).toBeInTheDocument()

    // Several sets have blocks of their own, and the way on stands under all of them.
    await events.click(next)
    const sets = await screen.findByRole('region', { name: 'Push-ups' })
    expect(within(sets).queryByRole('button', { name: 'Next' })).toBeNull()
  })

  it('is put aside with the cross', async () => {
    const { events, router } = open()
    await screen.findByRole('button', { name: 'Next' })
    expect(screen.queryByRole('link', { name: 'Back' })).toBeNull()
    await events.click(screen.getByRole('link', { name: 'Close' }))
    expect(router.state.location.pathname).toBe('/workouts')
  })

  it('switches between the full and the short version', async () => {
    const { calls, events } = open(demoRoutineToday())
    const version = within(
      await screen.findByRole('group', { name: 'Version' }),
    )
    expect(
      version.getByRole('button', { name: 'Full · 20 min', pressed: true }),
    ).toBeInTheDocument()
    await events.click(version.getByRole('button', { name: 'Short · 5 min' }))
    expect(await screen.findByText('0 / 1')).toBeInTheDocument()
    await events.click(version.getByRole('button', { name: 'Full · 20 min' }))
    expect(await screen.findByText('0 / 3')).toBeInTheDocument()
    expect(patches(calls)).toEqual([{ variant_index: 1 }, { variant_index: 0 }])
  })

  it('asks before finishing with too few sets', async () => {
    const { calls, events } = open()
    await tickMainPart(events, ['Mark Push-ups, set 1'])
    await events.click(screen.getByRole('button', { name: 'Finish' }))
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Finish the session?' }),
    )
    expect(
      dialog.getByText(
        '1 of 5 sets done. 3 more count the session. Otherwise Upper body repeats next time.',
      ),
    ).toBeInTheDocument()
    await events.click(dialog.getByRole('button', { name: 'Resume' }))
    expect(patches(calls)).toEqual([])
    await events.click(screen.getByRole('button', { name: 'Finish' }))
    await events.click(
      await screen.findByRole('button', { name: 'Finish now' }),
    )
    expect(
      await screen.findByRole('heading', { name: '1 of 5' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByText(
        '4 sets are needed to count. Upper body repeats next time.',
      ),
    ).toBeInTheDocument()
    expect(patches(calls)).toEqual([
      expect.objectContaining({ finished: true }),
    ])
  })

  it('shows the result, reopens the workout and goes back to Today', async () => {
    const { calls, events, router } = open()
    await tickMainPart(events, [
      'Mark Push-ups, set 1',
      'Mark Push-ups, set 2',
      'Mark Push-ups, set 3',
      'Mark Plank, set 1',
    ])
    expect(await screen.findByText('Enough to count')).toBeInTheDocument()
    await events.type(screen.getByLabelText('Note'), 'Easy')
    await events.click(screen.getByRole('button', { name: 'Finish' }))
    expect(
      await screen.findByRole('heading', { name: 'Counted' }),
    ).toBeInTheDocument()
    expect(patches(calls).at(-1)).toMatchObject({ finished: true })
    expect(JSON.stringify(patches(calls))).toContain('Easy')

    await events.click(screen.getByRole('button', { name: 'Reopen' }))
    expect(await screen.findByText('4 / 5')).toBeInTheDocument()
    await events.click(
      await screen.findByRole('button', { name: /^Main part/ }),
    )
    await events.click(screen.getByRole('button', { name: 'Finish' }))
    await events.click(await screen.findByRole('button', { name: 'Done' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/workouts'),
    )
  })

  it('says that a change was not saved', async () => {
    const { events } = open(demoToday(), {}, ({ method }) =>
      method === 'PUT'
        ? json(409, { error: { code: 'workout_finished' } })
        : undefined,
    )
    await events.click(await mark('Mark Arm circles'))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})

describe('the last workout of a program', () => {
  it('offers the next one, a repeat, or to decide later', async () => {
    const program = demoToday({
      progress: { done: 12, total: 12, number: 1, over: true },
    })
    const [plan] = program.choices
    program.choices = [{ ...plan, number: 12 }]
    const session = finishedSession(newSession('s-1', program))
    const { calls, events, router } = open(program, session)
    // As right after it was finished.
    await act(() =>
      router.navigate('/workouts/sessions/s-1', { state: { result: true } }),
    )
    expect(await screen.findByText('Program finished')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '12 of 12' })).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Build the next one' }),
    ).toBeInTheDocument()
    await events.click(
      screen.getByRole('button', { name: 'Repeat the program' }),
    )
    await waitFor(() => expect(patches(calls)).toEqual([{ starts_over: true }]))
  })
})

describe('a record', () => {
  it('only shows what was done and can be deleted', async () => {
    const item = demoToday()
    const { calls, events, router } = open(
      item,
      finishedSession(newSession('s-1', item), { note: 'Felt strong' }),
    )
    expect(await screen.findByText('Felt strong')).toBeInTheDocument()
    expect(screen.getByText('Upper body A · March 4')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Mark Push-ups, set 1' }),
    ).toBeDisabled()
    await events.click(screen.getByRole('button', { name: 'Delete record' }))
    await events.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Delete',
      }),
    )
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/workouts/calendar'),
    )
    expect(calls.some(({ method }) => method === 'DELETE')).toBe(true)
  })

  it('says when there is no such workout', async () => {
    fakeApi(demoUser(), fakeWorkouts([]))
    renderRoute('/workouts/sessions/nothing')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This workout was not found.',
    )
  })
})

describe('an exercise of the workout', () => {
  async function openAbout() {
    const view = open()
    await view.events.click(
      await screen.findByRole('button', { name: /^Main part/ }),
    )
    await view.events.click(await mark('About Push-ups'))
    return view
  }

  it('is described', async () => {
    await openAbout()
    const sheet = within(
      await screen.findByRole('dialog', { name: 'Push-ups' }),
    )
    expect(sheet.getByText('Hands under the shoulders.')).toBeInTheDocument()
    expect(sheet.getByText(/Body in one straight line/)).toBeInTheDocument()
    expect(sheet.getByText('Set 3')).toBeInTheDocument()
  })

  it('is changed in the program and in this workout', async () => {
    const { calls, events } = await openAbout()
    await events.click(
      await screen.findByRole('button', { name: 'Edit exercise' }),
    )
    const sheet = within(
      await screen.findByRole('dialog', { name: 'Exercise' }),
    )
    await events.click(sheet.getByRole('button', { name: 'Add set' }))
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    const [change, replan] = patches(calls)
    expect(change).toMatchObject({
      document: {
        workouts: [
          {
            variants: [
              {
                stages: [
                  {},
                  { exercises: [{ sets: [{ count: 4, reps: 8 }] }, {}] },
                ],
              },
              {},
            ],
          },
          {},
        ],
      },
    })
    expect(replan).toEqual({ variant_index: 0 })
  })

  it('is only described without a network', async () => {
    await openAbout()
    act(() => reportNoConnection())
    expect(
      await screen.findByText(
        'The exercise can be edited once you are back online.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Edit exercise' }),
    ).not.toBeInTheDocument()
  })
})
