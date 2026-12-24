import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import { combine } from '@/test/fakePrograms'
import { demoRoutineToday, demoToday, fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
})

const first = demoToday()
const second = demoToday({
  program_id: '00000000-0000-4000-9000-000000000002',
  name: 'Balance',
  weekdays: [1, 2, 3, 4, 5, 6, 7],
})

function open(routes: FakeRoutes = () => undefined) {
  const calls = fakeApi(
    demoUser({
      enabled_sections: ['workouts'],
      completed_section_setups: ['workouts'],
      // An archived program keeps its place until the order is saved again.
      workout_program_order: [crypto.randomUUID(), second.program_id],
    }),
    combine(routes, fakeWorkouts([first, second, demoRoutineToday()])),
  )
  return { calls, ...renderRoute('/workouts/order') }
}

const saves = (calls: ReturnType<typeof fakeApi>) =>
  calls.filter(
    (call) => call.method === 'PATCH' && call.path === '/api/v1/auth/me',
  )

it('saves the new order with the tick and goes back to the programs', async () => {
  const events = userEvent.setup()
  const { calls, router } = open()
  expect(await screen.findAllByText('Every day')).toHaveLength(2)
  expect(screen.getByText('Mon, Wed, Fri')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()

  await events.click(
    screen.getByRole('button', { name: 'Move up · Home basics' }),
  )
  expect(saves(calls)).toEqual([])
  await events.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() =>
    expect(router.state.location.pathname).toBe('/workouts/programs'),
  )
  expect(saves(calls).map((call) => call.body)).toEqual([
    {
      workout_program_order: [
        first.program_id,
        second.program_id,
        demoRoutineToday().program_id,
      ],
    },
  ])
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('asks before losing the new order', async () => {
  const events = userEvent.setup()
  const { calls, router } = open()
  await events.click(
    await screen.findByRole('button', { name: 'Move up · Home basics' }),
  )
  await events.click(screen.getByRole('link', { name: 'Back' }))
  expect(
    await screen.findByText('The new order isn’t saved yet.'),
  ).toBeInTheDocument()
  await events.click(screen.getByRole('button', { name: 'Don’t save' }))
  await waitFor(() =>
    expect(router.state.location.pathname).toBe('/workouts/programs'),
  )
  expect(saves(calls)).toEqual([])
})

it('keeps the new order on the page when it could not be saved', async () => {
  const events = userEvent.setup()
  const { router } = open(({ method, path }) =>
    method === 'PATCH' && path === '/api/v1/auth/me'
      ? json(503, { error: { code: 'internal_error' } })
      : undefined,
  )
  await events.click(
    await screen.findByRole('button', { name: 'Move up · Home basics' }),
  )
  await events.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not save. Check your connection and try again.',
  )
  expect(router.state.location.pathname).toBe('/workouts/order')
  expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual(
    [
      expect.stringContaining('Home basics'),
      expect.stringContaining('Balance'),
      expect.stringContaining('Morning routine'),
    ],
  )
})
