import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BodyWeightResponse } from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { combine, demoProgram, fakePrograms } from '@/test/fakePrograms'
import { fakeWeights, WEIGHT_TODAY } from '@/test/fakeWeights'
import { demoToday, fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// Made-up weights.
const WEIGHTS: BodyWeightResponse[] = [
  { date: '2025-12-01', weight_kg: 84 },
  { date: '2026-02-10', weight_kg: 82.5 },
  { date: '2026-03-01', weight_kg: 81.8 },
]

function open(
  path: string,
  weights: BodyWeightResponse[] = WEIGHTS,
  goal: number | null = null,
) {
  const calls = fakeApi(
    demoUser(),
    combine(
      fakeWeights(weights, goal),
      fakeWorkouts([demoToday()]),
      fakePrograms([demoProgram()]),
    ),
  )
  const events = userEvent.setup()
  renderRoute(path)
  return { calls, events }
}

async function weightCard() {
  const today = await screen.findByRole('region', { name: 'Today' })
  return within(today).getByText('Body weight').closest('li')!
}

describe('the body weight card', () => {
  it('shows the latest weight and records today', async () => {
    const { calls, events } = open('/workouts', WEIGHTS, 80)

    const card = await weightCard()
    expect(await within(card).findByText('81.8 kg')).toBeInTheDocument()
    expect(
      within(card).getByText(
        'On March 1, 2026 · -0.7 kg since the previous one',
      ),
    ).toBeInTheDocument()
    expect(
      within(card).getByText('-1.8 kg to the goal of 80 kg'),
    ).toBeInTheDocument()

    await events.type(within(card).getByLabelText("Today's weight, kg"), '81,4')
    await events.click(within(card).getByRole('button', { name: 'Save' }))

    expect(await within(card).findByText('81.4 kg')).toBeInTheDocument()
    expect(within(card).getByText(/^Today ·/)).toBeInTheDocument()
    const put = calls.find((call) => call.method === 'PUT')
    expect(put).toMatchObject({
      path: `/api/v1/body-weights/${WEIGHT_TODAY}`,
      body: { weight_kg: 81.4 },
    })
  })

  it('invites the first weight and refuses a wrong one', async () => {
    const { calls, events } = open('/workouts', [])

    const card = await weightCard()
    expect(
      await within(card).findByText('No weight recorded yet'),
    ).toBeInTheDocument()
    expect(within(card).queryByText(/to the goal/)).not.toBeInTheDocument()
    await events.type(within(card).getByLabelText("Today's weight, kg"), '5')

    expect(
      within(card).getByText('Enter a weight from 20 to 500 kg.'),
    ).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)
  })

  it('opens the weight page', async () => {
    const { events } = open('/workouts')

    const card = await weightCard()
    await events.click(
      within(card).getByRole('link', { name: 'History and chart' }),
    )

    expect(
      await screen.findByRole('heading', { name: 'Body weight', level: 1 }),
    ).toBeInTheDocument()
  })
})

describe('the body weight page', () => {
  it('summarises a period and switches periods', async () => {
    const { calls, events } = open('/workouts/weight')

    expect(await screen.findByText('Change')).toBeInTheDocument()
    // 3 months: the weights of February 10 and March 1.
    expect(screen.getByText('-0.7 kg')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: '3 months', pressed: true }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('img', { name: 'Body weight chart' }),
    ).toBeInTheDocument()

    await events.click(screen.getByRole('button', { name: 'All time' }))

    expect(await screen.findByText('-2.2 kg')).toBeInTheDocument()
    expect(
      screen.getByText('From December 1, 2025 to March 4, 2026'),
    ).toBeInTheDocument()
    expect(calls.some((call) => call.path.endsWith('period=all'))).toBe(true)
  })

  it('says when a period has no weights', async () => {
    const { events } = open('/workouts/weight', [
      { date: '2025-12-01', weight_kg: 84 },
    ])

    await events.click(await screen.findByRole('button', { name: 'Month' }))

    expect(
      await screen.findByText('No weights in this period.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Body weight chart' })).toBeNull()
  })

  it('records a past day, edits and deletes from the history', async () => {
    const { calls, events } = open('/workouts/weight')

    const history = await screen.findByRole('region', { name: 'History' })
    expect(
      await within(history).findByText('March 1, 2026'),
    ).toBeInTheDocument()

    await events.click(
      within(history).getByRole('button', {
        name: 'Edit the weight of February 10, 2026',
      }),
    )
    const entry = screen.getByRole('region', {
      name: 'Weight of February 10, 2026',
    })
    expect(within(entry).getByLabelText('Day')).toHaveValue('2026-02-10')
    const kg = within(entry).getByLabelText('Weight, kg')
    expect(kg).toHaveValue('82.5')
    await events.clear(kg)
    await events.type(kg, '82.9')
    await events.click(within(entry).getByRole('button', { name: 'Save' }))

    expect(await within(history).findByText('82.9 kg')).toBeInTheDocument()
    expect(calls.find((call) => call.method === 'PUT')?.path).toBe(
      '/api/v1/body-weights/2026-02-10',
    )
    expect(
      screen.getByRole('region', { name: 'Record a weight' }),
    ).toBeInTheDocument()

    await events.click(
      within(history).getByRole('button', {
        name: 'Delete the weight of March 1, 2026',
      }),
    )
    await waitFor(() =>
      expect(within(history).queryByText('March 1, 2026')).toBeNull(),
    )
    expect(
      calls.some(
        (call) =>
          call.method === 'DELETE' &&
          call.path === '/api/v1/body-weights/2026-03-01',
      ),
    ).toBe(true)
  })

  it('loads more of a long history', async () => {
    // January 1 to February 4.
    const many = Array.from({ length: 35 }, (_, index) => ({
      date: new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10),
      weight_kg: 80 + index / 10,
    }))
    const { events } = open('/workouts/weight', many)

    const history = await screen.findByRole('region', { name: 'History' })
    await within(history).findByText('February 4, 2026')
    expect(within(history).getAllByRole('listitem')).toHaveLength(30)

    await events.click(
      within(history).getByRole('button', { name: 'Show more' }),
    )

    await waitFor(() =>
      expect(within(history).getAllByRole('listitem')).toHaveLength(
        many.length,
      ),
    )
    expect(
      within(history).queryByRole('button', { name: 'Show more' }),
    ).toBeNull()
  })

  it('sets, changes and removes the optional goal', async () => {
    const { calls, events } = open('/workouts/weight')

    const goal = await screen.findByRole('region', { name: 'Goal' })
    await events.click(within(goal).getByRole('button', { name: 'Set a goal' }))
    await events.type(within(goal).getByLabelText('Goal weight, kg'), '78')
    await events.click(within(goal).getByRole('button', { name: 'Save' }))

    expect(await within(goal).findByText('78 kg')).toBeInTheDocument()
    expect(
      await screen.findByText('-3.8 kg to the goal of 78 kg'),
    ).toBeInTheDocument()
    expect(
      calls.find((call) => call.path === '/api/v1/body-weight-goal')?.body,
    ).toEqual({ weight_kg: 78 })

    await events.click(within(goal).getByRole('button', { name: 'Change' }))
    expect(within(goal).getByLabelText('Goal weight, kg')).toHaveValue('78')
    await events.click(within(goal).getByRole('button', { name: 'Cancel' }))

    await events.click(
      within(goal).getByRole('button', { name: 'Remove the goal' }),
    )
    expect(
      await within(goal).findByRole('button', { name: 'Set a goal' }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/to the goal/)).toBeNull()
  })
})
