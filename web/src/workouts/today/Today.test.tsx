import { act, screen, waitFor, within } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TodayProgram } from '@/api/generated'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import { demoEntry, fakeCalendar } from '@/test/fakeCalendar'
import { combine, demoProgram, fakePrograms } from '@/test/fakePrograms'
import {
  demoRoutineToday,
  demoToday,
  fakeWorkouts,
  finishedSession,
  newSession,
  TODAY,
} from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
})

function open(today: TodayProgram[], ...routes: FakeRoutes[]) {
  const calls = fakeApi(
    demoUser(),
    combine(
      ...routes,
      fakeWorkouts(today),
      fakePrograms(today.map(({ program_id: id }) => demoProgram({ id }))),
      fakeCalendar([]),
    ),
  )
  return { calls, events: userEvent.setup(), ...renderRoute('/workouts') }
}

const starts = (calls: ReturnType<typeof fakeApi>) =>
  calls
    .filter(
      ({ method, path }) => method === 'POST' && path.endsWith('sessions'),
    )
    .map(({ body }) => body)

describe('the plan of the day', () => {
  it('leads with the workout in turn and starts it with one tap', async () => {
    const { calls, events, router } = open([demoToday(), demoRoutineToday()])
    expect(
      await screen.findByRole('heading', { name: 'Home basics' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Today · March 4')).toBeInTheDocument()
    expect(
      screen.getByText('Upper body A · 1 of 12 · 5 sets · 20 min'),
    ).toBeInTheDocument()

    await events.click(screen.getByRole('button', { name: 'Start' }))

    expect(await screen.findByText('0 / 5')).toBeInTheDocument()
    expect(router.state.location.pathname).toMatch(/^\/workouts\/sessions\//)
    expect(starts(calls)).toEqual([
      expect.objectContaining({ workout_index: 0, variant_index: 0 }),
    ])
  })

  it('starts another workout of the program instead', async () => {
    const { calls, events } = open([demoToday()])
    await events.click(
      await screen.findByRole('button', { name: 'Another workout' }),
    )
    const sheet = within(
      await screen.findByRole('dialog', { name: 'What to do today?' }),
    )
    expect(
      sheet.getAllByRole('button').map(({ textContent }) => textContent),
    ).toEqual([
      'Upper body AAs planned · 3 exercises · 20 min',
      'Upper body B2 exercises · 20 min',
      'Lower body1 exercise · 20 min',
      'Cancel',
    ])
    expect(
      sheet.getByText('The program goes on from the one you choose.'),
    ).toBeInTheDocument()
    await events.click(sheet.getByRole('button', { name: /^Lower body/ }))
    expect(await screen.findByText('0 / 3')).toBeInTheDocument()
    expect(starts(calls)).toEqual([
      expect.objectContaining({ workout_index: 1, variant_index: 0 }),
    ])
  })

  it('asks which version of another activity to start', async () => {
    const { calls, events } = open([demoToday(), demoRoutineToday()])
    await events.click(
      await screen.findByRole('button', { name: /^Morning routine/ }),
    )
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Morning routine' }),
    )
    await events.click(
      dialog.getByRole('button', { name: 'Short version · 5 min' }),
    )
    expect(await screen.findByText('0 / 1')).toBeInTheDocument()
    expect(starts(calls)).toEqual([
      expect.objectContaining({ workout_index: 0, variant_index: 1 }),
    ])
  })

  it('says why a workout did not start', async () => {
    const { events } = open([demoToday()], ({ method, path }) =>
      method === 'POST' && path === '/api/v1/sessions'
        ? json(409, { error: { code: 'workout_exists' } })
        : undefined,
    )
    await events.click(await screen.findByRole('button', { name: 'Start' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This program already has a workout today.',
    )
  })

  it('goes on with the open workout first', async () => {
    const routine = demoRoutineToday()
    const session = newSession('s-1', routine)
    open([demoToday(), { ...routine, session }])
    expect(
      await screen.findByRole('heading', { name: 'Morning routine' }),
    ).toBeInTheDocument()
    expect(screen.getByText('0 of 3 sets done')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute(
      'href',
      '/workouts/sessions/s-1',
    )
    expect(
      screen.getByRole('button', { name: /^Home basics/ }),
    ).toBeInTheDocument()
  })

  it('says what comes next when everything is done', async () => {
    const program = demoToday()
    const session = finishedSession(newSession('s-1', program))
    open([{ ...program, session }])
    expect(
      await screen.findByRole('heading', { name: 'All done today' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Next is Home basics: Friday, March 6'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /^Home basics/ }),
    ).toHaveTextContent('5 of 5 · Counted')
  })

  it('lets a workout be done on a rest day', async () => {
    const { events } = open([
      demoToday({ scheduled: false, next_date: '2026-03-05' }),
    ])
    expect(
      await screen.findByRole('heading', { name: 'Rest day' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Next is Home basics: tomorrow'),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Start today' }))
    expect(await screen.findByText('0 / 5')).toBeInTheDocument()
  })

  it('moves a skipped workout down with its reason', async () => {
    const program = demoToday()
    open(
      [program],
      fakeCalendar([
        demoEntry(TODAY, 'skipped_unable', { program_id: program.program_id }),
      ]),
    )
    expect(await screen.findByText('Not scheduled today')).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveTextContent('Can’t')
  })

  it('invites to add the first activity', async () => {
    const { events } = open([])
    expect(
      await screen.findByRole('heading', { name: 'First activity' }),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Add activity' }))
    const sheet = within(
      await screen.findByRole('dialog', { name: 'New activity' }),
    )
    expect(
      sheet.getAllByRole('link').map((link) => link.getAttribute('href')),
    ).toEqual([
      '/workouts/new/assistant',
      '/workouts/new/samples',
      '/workouts/new/edit',
    ])
  })
})

describe('offers to change the program', () => {
  it('comes after a long break and can be declined', async () => {
    const program = demoToday({ break_days: 16 })
    const { calls, events } = open([program])
    expect(await screen.findByText('16 days off')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Update with an AI assistant' }),
    ).toHaveAttribute(
      'href',
      `/workouts/programs/${program.program_id}/assistant`,
    )
    await events.click(screen.getByRole('button', { name: 'Keep as it is' }))
    await waitFor(() =>
      expect(
        calls.filter(({ method, path }) =>
          `${method} ${path}`.startsWith('POST /api/v1/programs/'),
        ),
      ).toEqual([
        expect.objectContaining({
          path: `/api/v1/programs/${program.program_id}/keep`,
        }),
      ]),
    )
  })

  it('comes when the whole program is done and repeats it', async () => {
    const program = demoToday({
      progress: { done: 12, total: 12, number: 1, over: true },
    })
    const { calls, events } = open([program])
    expect(await screen.findByText('Home basics is finished')).toBeVisible()
    await events.click(screen.getByRole('button', { name: 'Repeat it' }))
    await waitFor(() =>
      expect(calls.find(({ method }) => method === 'PATCH')).toMatchObject({
        path: `/api/v1/programs/${program.program_id}`,
        body: { starts_over: true },
      }),
    )
  })
})

it('says without a network that a workout can still be started', async () => {
  open([demoToday()])
  await screen.findByRole('button', { name: 'Start' })
  act(() => onlineManager.setOnline(false))
  expect(screen.getByText('You can still start a workout')).toBeInTheDocument()
  act(() => onlineManager.setOnline(true))
})
