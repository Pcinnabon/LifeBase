import { onlineManager } from '@tanstack/react-query'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getGetBodyWeightStatsQueryKey,
  type BodyWeightResponse,
  type UserResponse,
} from '@/api/generated'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import { demoItem, demoPlan, fakePlans } from '@/test/fakePlans'
import { combine } from '@/test/fakePrograms'
import { fakeWeights, WEIGHT_TODAY } from '@/test/fakeWeights'
import {
  demoRoutineToday,
  demoToday,
  fakeWorkouts,
  newSession,
} from '@/test/fakeWorkouts'
import { renderRoute, testQueryClient } from '@/test/render'

afterEach(() => {
  onlineManager.setOnline(true)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const yesterday = { date: '2026-03-03', weight_kg: 72.4 }
const today = { date: WEIGHT_TODAY, weight_kg: 72 }

const member: Partial<UserResponse> = {
  enabled_sections: ['workouts', 'health'],
  completed_section_setups: ['workouts', 'health'],
}

function open({
  path = '/workouts',
  user = member,
  weights = [yesterday],
  programs = [demoToday()],
  before = () => undefined,
}: {
  path?: string
  user?: Partial<UserResponse>
  weights?: BodyWeightResponse[]
  programs?: ReturnType<typeof demoToday>[]
  before?: FakeRoutes
} = {}) {
  const queryClient = testQueryClient()
  const calls = fakeApi(
    demoUser(user),
    combine(before, fakeWeights(weights), fakeWorkouts(programs)),
  )
  const events = userEvent.setup()
  const { router } = renderRoute(path, queryClient)
  /** The page knows whether the weight is missing. */
  const known = () =>
    waitFor(() =>
      expect(
        queryClient.getQueryData(
          getGetBodyWeightStatsQueryKey({ period: 'month' }),
        ),
      ).toBeDefined(),
    )
  return { calls, events, router, known }
}

const changesOf = (calls: ReturnType<typeof fakeApi>) =>
  calls
    .filter(({ method }) => method !== 'GET')
    .map(({ method, path }) => `${method} ${path}`)

const question = () => screen.findByRole('heading', { name: 'Log weight?' })
const start = () => screen.findByRole('button', { name: 'Start' })

describe('before a workout without today’s weight', () => {
  it('records the weight and starts; Back does not ask again', async () => {
    const { calls, events, router, known } = open()
    await known()
    await events.click(await start())

    await question()
    expect(screen.getByText(/Home basics/)).toBeInTheDocument()
    expect(changesOf(calls)).toEqual([])
    const kg = screen.getByLabelText('Weight, kg')
    expect(kg).toHaveValue('')
    expect(kg).toHaveAccessibleDescription('Yesterday · 72.4 kg')
    await events.type(kg, '72,1')
    await events.click(screen.getByRole('button', { name: 'Log and start' }))

    expect(await screen.findByText('0 / 5')).toBeInTheDocument()
    expect(changesOf(calls)).toEqual([
      `PUT /api/v1/body-weights/${WEIGHT_TODAY}`,
      'POST /api/v1/sessions',
    ])
    await router.navigate(-1)
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/workouts'),
    )
  })

  it('starts without the weight after "Skip"', async () => {
    const { calls, events, known } = open()
    await known()
    await events.click(await start())
    await question()
    await events.click(screen.getByRole('button', { name: 'Skip' }))
    expect(await screen.findByText('0 / 5')).toBeInTheDocument()
    expect(changesOf(calls)).toEqual(['POST /api/v1/sessions'])
  })

  it('keeps the version the member chose, also from the plan of the day', async () => {
    const routine = demoRoutineToday()
    const { calls, events, known } = open({
      path: '/',
      programs: [routine],
      before: fakePlans(
        demoPlan({
          today: WEIGHT_TODAY,
          items: [
            demoItem(routine.name, {
              source_section: 'workouts',
              source_ref: `${routine.program_id}:${WEIGHT_TODAY}`,
              day: WEIGHT_TODAY,
              completion: 'section',
            }),
          ],
        }),
      ),
    })
    await known()
    await events.click(
      await screen.findByRole('button', { name: /^Morning routine/ }),
    )
    await events.click(await start())
    await events.click(
      await screen.findByRole('button', { name: 'Short version · 5 min' }),
    )
    await question()
    await events.click(screen.getByRole('button', { name: 'Skip' }))
    expect(await screen.findByText('0 / 1')).toBeInTheDocument()
    expect(
      calls.find(({ path }) => path === '/api/v1/sessions')?.body,
    ).toMatchObject({ workout_index: 0, variant_index: 1 })
  })

  it('does not start with a wrong weight', async () => {
    const { calls, events, known } = open()
    await known()
    await events.click(await start())
    await question()
    await events.type(screen.getByLabelText('Weight, kg'), '7')
    await events.click(screen.getByRole('button', { name: 'Log and start' }))
    expect(
      await screen.findByText('Enter a weight from 20 to 500 kg.'),
    ).toBeInTheDocument()
    expect(changesOf(calls)).toEqual([])
  })

  it('says why the workout has not started, and the weight stays', async () => {
    let fails = true
    const { calls, events, known } = open({
      before: ({ method, path }) =>
        fails && method === 'POST' && path === '/api/v1/sessions'
          ? json(500, { error: { code: 'internal_error' } })
          : undefined,
    })
    await known()
    await events.click(await start())
    await question()
    await events.type(screen.getByLabelText('Weight, kg'), '72.1')
    await events.click(screen.getByRole('button', { name: 'Log and start' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    fails = false
    await events.click(screen.getByRole('button', { name: 'Log and start' }))
    expect(await screen.findByText('0 / 5')).toBeInTheDocument()
    expect(changesOf(calls).at(-1)).toBe('POST /api/v1/sessions')
  })
})

describe('the workout starts at once', () => {
  it.each([
    ['when today’s weight is recorded', { weights: [today] }],
    [
      'without the Health section',
      { user: { ...member, enabled_sections: ['workouts' as const] } },
    ],
  ])('%s', async (_, options) => {
    const { calls, events } = open(options)
    await events.click(await start())
    expect(await screen.findByText('0 / 5')).toBeInTheDocument()
    expect(changesOf(calls)).toEqual(['POST /api/v1/sessions'])
  })

  it('without a network, where a weight cannot be saved', async () => {
    const { events, known } = open({
      before: ({ method, path }) => {
        if (method === 'POST' && path === '/api/v1/sessions') {
          throw new TypeError('Failed to fetch')
        }
        return undefined
      },
    })
    await known()
    const button = await start()
    onlineManager.setOnline(false)
    await events.click(button)
    expect(await screen.findByText('0 / 5')).toBeInTheDocument()
  })

  it('and an open workout goes on without a question', async () => {
    const item = demoToday()
    const session = newSession('00000000-0000-4000-9000-0000000000aa', item)
    const { events, known } = open({ programs: [{ ...item, session }] })
    await known()
    await events.click(await screen.findByRole('link', { name: 'Continue' }))
    expect(await screen.findByText('0 / 5')).toBeInTheDocument()
  })
})

describe('an old address of the question', () => {
  const item = demoToday()
  const address = (program: string) =>
    `/health/before?program=${program}&workout=0&variant=0`

  it.each([
    ['of an unknown program', { path: address('unknown') }],
    [
      'when the weight is recorded',
      { path: address(item.program_id), weights: [today] },
    ],
    [
      'when the workout is started',
      {
        path: address(item.program_id),
        programs: [
          {
            ...item,
            session: newSession('00000000-0000-4000-9000-0000000000aa', item),
          },
        ],
      },
    ],
  ])('%s leads to Workouts', async (_, options) => {
    const { router } = open(options)
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/workouts'),
    )
  })
})
