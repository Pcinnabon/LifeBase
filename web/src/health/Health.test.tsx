import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BodyWeightResponse } from '@/api/generated'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import { combine } from '@/test/fakePrograms'
import { fakeWeights, WEIGHT_TODAY } from '@/test/fakeWeights'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// Made-up weights; today in the fake API is March 4.
const WEIGHTS: BodyWeightResponse[] = [
  { date: '2025-12-01', weight_kg: 84 },
  { date: '2026-02-10', weight_kg: 82.5 },
  { date: '2026-03-01', weight_kg: 81.8 },
]
const TODAY = { date: WEIGHT_TODAY, weight_kg: 81.5 }

const member = demoUser({
  enabled_sections: ['workouts', 'health'],
  completed_section_setups: ['workouts', 'health'],
})

function open({
  weights = WEIGHTS,
  goal = null,
  user = member,
  path = '/health',
  before,
}: {
  weights?: BodyWeightResponse[]
  goal?: number | null
  user?: typeof member
  path?: string
  /** Answers before the fake weights do. */
  before?: FakeRoutes
} = {}) {
  const weightRoutes = fakeWeights(weights, goal)
  const calls = fakeApi(
    user,
    before ? combine(before, weightRoutes) : weightRoutes,
  )
  const events = userEvent.setup()
  const { router } = renderRoute(path)
  return { calls, events, router }
}

const changesOf = (calls: ReturnType<typeof fakeApi>) =>
  calls.filter(({ method }) => method !== 'GET')

const records = () => screen.findByRole('heading', { name: 'Records' })
const recordRow = (name: RegExp) => screen.findByRole('button', { name })

describe('the page of Health', () => {
  it('shows the last weight, how far the goal is and the period', async () => {
    const { calls, events } = open({ goal: 78 })

    expect(
      await screen.findByRole('heading', { name: '81.8 kg' }),
    ).toBeInTheDocument()
    expect(screen.getByText('3.8 kg to goal')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Goal · 78 kg' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('img', { name: 'Weight chart' }),
    ).toBeInTheDocument()
    expect(screen.getByText('−0.7 kg')).toBeInTheDocument()
    expect(screen.getByText('81.8 / 82.5')).toBeInTheDocument()

    await events.click(screen.getByRole('button', { name: 'All' }))

    expect(await screen.findByText('−2.2 kg')).toBeInTheDocument()
    expect(calls.some(({ path }) => path.endsWith('period=all'))).toBe(true)
  })

  it('says what the period has changed when there is no goal', async () => {
    const { events } = open()
    expect(await screen.findByText('−0.7 kg this month')).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'All' }))
    expect(await screen.findByText('−2.2 kg overall')).toBeInTheDocument()
  })

  it('says when a period has too little for a chart', async () => {
    open({ weights: [{ date: '2025-12-01', weight_kg: 84 }] })
    expect(
      await screen.findByText('No records in this period.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Weight chart' })).toBeNull()
  })

  it('needs two records for a chart', async () => {
    open({ weights: [TODAY] })
    expect(
      await screen.findByText('Two records unlock the chart.'),
    ).toBeInTheDocument()
  })

  it('is where the old address of the weight leads', async () => {
    const { router } = open({ path: '/workouts/weight' })
    await records()
    expect(router.state.location.pathname).toBe('/health')
  })

  it('offers to try again when it does not load', async () => {
    let fails = true
    const { events } = open({
      before: ({ path }) =>
        fails && path.startsWith('/api/v1/stats/body-weight')
          ? json(500, { error: { code: 'internal_error' } })
          : undefined,
    })
    const retry = await screen.findByRole('button', { name: 'Try again' })
    fails = false
    await events.click(retry)
    await records()
  })
})

describe('the first weight', () => {
  it('is the whole page and opens the section', async () => {
    const { calls, events } = open({
      weights: [],
      user: demoUser({
        enabled_sections: ['health'],
        completed_section_setups: [],
      }),
    })
    expect(
      await screen.findByRole('heading', { name: 'First weigh-in' }),
    ).toBeInTheDocument()

    await events.click(screen.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByText('Enter a weight from 20 to 500 kg.'),
    ).toBeInTheDocument()
    expect(changesOf(calls)).toEqual([])

    await events.type(screen.getByLabelText('Weight, kg'), '72,4')
    await events.click(screen.getByRole('button', { name: 'Save' }))

    expect(
      await screen.findByRole('heading', { name: '72.4 kg' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Weight saved')).toBeInTheDocument()
    expect(changesOf(calls)).toEqual([
      {
        method: 'PUT',
        path: `/api/v1/body-weights/${WEIGHT_TODAY}`,
        body: { weight_kg: 72.4 },
      },
    ])
  })

  it('says that it has turned the section on', async () => {
    const { events } = open({
      weights: [],
      user: demoUser({ enabled_sections: ['workouts'] }),
    })
    await events.type(await screen.findByLabelText('Weight, kg'), '72.4')
    await events.click(screen.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByText('Weight saved, Health is enabled'),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('link', { name: 'Health' }),
    ).toBeInTheDocument()
  })
})

describe('a record', () => {
  it('is added for today, with the last one as a hint', async () => {
    const { calls, events } = open()
    await events.click(await screen.findByRole('button', { name: 'Log today' }))
    const sheet = await screen.findByRole('dialog', { name: 'Log weight' })
    expect(within(sheet).getByLabelText('Date')).toHaveValue(WEIGHT_TODAY)
    const kg = within(sheet).getByLabelText('Weight, kg')
    expect(kg).toHaveValue('')
    expect(kg).toHaveAccessibleDescription('March 1 · 81.8 kg')

    await events.type(kg, '81.5')
    await events.click(within(sheet).getByRole('button', { name: 'Save' }))

    expect(
      await screen.findByRole('button', { name: 'Edit weight' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '81.5 kg' })).toBeInTheDocument()
    expect(changesOf(calls)).toHaveLength(1)
  })

  it('of another day warns that it takes the place of one', async () => {
    const { calls, events } = open()
    await events.click(
      await screen.findByRole('button', { name: 'Add another day' }),
    )
    const sheet = await screen.findByRole('dialog', { name: 'Log weight' })
    const day = within(sheet).getByLabelText('Date')
    expect(day).toHaveValue('2026-03-03')

    await events.clear(day)
    await events.type(day, '2026-03-01')
    expect(
      await within(sheet).findByText(/^This day already has 81.8 kg/),
    ).toBeInTheDocument()

    await events.clear(day)
    await events.type(day, '2026-03-09')
    expect(
      await within(sheet).findByText('This day has not come yet.'),
    ).toBeInTheDocument()
    await events.type(within(sheet).getByLabelText('Weight, kg'), '80')
    await events.click(within(sheet).getByRole('button', { name: 'Save' }))
    expect(changesOf(calls)).toEqual([])
  })

  it('is corrected, and a new date moves it', async () => {
    const { calls, events } = open()
    await events.click(await recordRow(/^February 10/))
    const sheet = await screen.findByRole('dialog', { name: 'Edit weight' })
    const day = within(sheet).getByLabelText('Date')
    expect(day).toHaveValue('2026-02-10')
    const kg = within(sheet).getByLabelText('Weight, kg')
    expect(kg).toHaveValue('82.5')

    await events.clear(day)
    await events.type(day, '2026-02-11')
    await events.clear(kg)
    await events.type(kg, '82.9')
    await events.click(within(sheet).getByRole('button', { name: 'Save' }))

    expect(await recordRow(/^February 11\s*82.9 kg/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^February 10/ })).toBeNull()
    expect(changesOf(calls)).toEqual([
      {
        method: 'PUT',
        path: '/api/v1/body-weights/2026-02-11',
        body: { weight_kg: 82.9, moved_from: '2026-02-10' },
      },
    ])
  })

  it('is deleted after a question', async () => {
    const { calls, events } = open()
    await events.click(await recordRow(/^March 1/))
    await events.click(await screen.findByRole('button', { name: 'Delete' }))
    const question = await screen.findByRole('alertdialog', {
      name: 'Delete record?',
    })
    expect(question).toHaveTextContent('March 1 · 81.8 kg')
    expect(changesOf(calls)).toEqual([])
    await events.click(within(question).getByRole('button', { name: 'Delete' }))

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^March 1/ })).toBeNull(),
    )
    expect(changesOf(calls)).toEqual([
      {
        method: 'DELETE',
        path: '/api/v1/body-weights/2026-03-01',
        body: null,
      },
    ])
  })

  it('is not lost by closing the sheet', async () => {
    const { events } = open()
    await events.click(await screen.findByRole('button', { name: 'Log today' }))
    await events.type(await screen.findByLabelText('Weight, kg'), '81.5')
    await events.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(
      await screen.findByText('The weight isn’t saved yet.'),
    ).toBeInTheDocument()
  })

  it('of a long time ago comes with "Show more"', async () => {
    // January 1 to February 14.
    const many = Array.from({ length: 45 }, (_, index) => ({
      date: new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10),
      weight_kg: 80 + index / 10,
    }))
    const { events } = open({ weights: many })
    const rows = () => screen.getAllByRole('button', { name: /^\w+ \d+.* kg$/ })
    await recordRow(/^February 14/)
    expect(rows()).toHaveLength(10)

    await events.click(screen.getByRole('button', { name: 'Show more' }))
    await recordRow(/^January 6/)
    expect(rows()).toHaveLength(40)

    await events.click(screen.getByRole('button', { name: 'Show more' }))
    await recordRow(/^January 1\s*80 kg$/)
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
  })
})

describe('the goal', () => {
  it('is set, changed and removed', async () => {
    const { calls, events } = open()
    await events.click(
      await screen.findByRole('button', { name: 'Set a goal' }),
    )
    let sheet = await screen.findByRole('dialog', { name: 'Goal' })
    expect(
      within(sheet).queryByRole('button', { name: 'Remove goal' }),
    ).toBeNull()
    await events.type(within(sheet).getByLabelText('Goal weight, kg'), '78')
    await events.click(within(sheet).getByRole('button', { name: 'Save' }))

    await events.click(
      await screen.findByRole('button', { name: 'Goal · 78 kg' }),
    )
    sheet = await screen.findByRole('dialog', { name: 'Goal' })
    expect(within(sheet).getByLabelText('Goal weight, kg')).toHaveValue('78')
    await events.click(
      within(sheet).getByRole('button', { name: 'Remove goal' }),
    )

    expect(
      await screen.findByRole('button', { name: 'Set a goal' }),
    ).toBeInTheDocument()
    expect(changesOf(calls).map(({ method, body }) => [method, body])).toEqual([
      ['PUT', { weight_kg: 78 }],
      ['DELETE', null],
    ])
  })

  it('says when it is reached', async () => {
    open({ goal: 81.8 })
    expect(await screen.findByText('Goal reached')).toBeInTheDocument()
  })
})
