import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProgramResponse } from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import {
  combine,
  demoDefinition,
  fakePrograms,
  fakeSamplesAndWeights,
} from '@/test/fakePrograms'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function open(
  path: string,
  { setUp = false, programs = [] as ProgramResponse[] } = {},
) {
  const calls = fakeApi(
    demoUser({ completed_section_setups: setUp ? ['workouts'] : [] }),
    combine(fakePrograms(programs), fakeSamplesAndWeights()),
  )
  const events = userEvent.setup()
  renderRoute(path)
  return { calls, events }
}

function programFile(content: unknown, name = 'my-program.json') {
  return new File([JSON.stringify(content)], name, {
    type: 'application/json',
  })
}

describe('the workouts section setup', () => {
  it('opens on the first visit and starts a sample with a weight', async () => {
    const { calls, events } = open('/workouts')

    expect(
      await screen.findByRole('heading', { name: 'Set up workouts' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument()
    await events.click(
      await screen.findByRole('button', { name: /Sample at home/ }),
    )
    // Practices are not workout programs.
    expect(
      screen.queryByRole('button', { name: /Sample stretching/ }),
    ).not.toBeInTheDocument()
    expect(screen.getByText('3 workouts a week · 6 weeks')).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Next' }))

    // The days come suggested for three workouts a week.
    expect(screen.getByRole('button', { name: 'Mon' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await events.click(
      screen.getByRole('button', { name: 'Start the program' }),
    )

    expect(
      await screen.findByRole('heading', { name: 'Body weight' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled()
    await events.type(screen.getByLabelText('Current weight, kg'), '72,5')
    await events.click(screen.getByRole('button', { name: 'Finish' }))

    expect(
      await screen.findByRole('heading', { name: 'Your programs' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Sample at home')).toBeInTheDocument()
    const start = calls.find(
      (call) => call.method === 'POST' && call.path === '/api/v1/programs',
    )
    expect(start?.body).toMatchObject({
      definition: { name: 'Sample at home' },
      weekdays: [1, 3, 5],
    })
    const weight = calls.find((call) => call.method === 'PUT')
    expect(weight?.path).toMatch(/^\/api\/v1\/body-weights\/\d{4}-\d{2}-\d{2}$/)
    expect(weight?.body).toEqual({ weight_kg: 72.5 })
    expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      completed_section_setups: ['workouts'],
    })
  })

  it('can go without a program and without a weight', async () => {
    const { calls, events } = open('/workouts/setup')

    await events.click(
      await screen.findByRole('button', { name: /No program for now/ }),
    )
    await events.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('Step 2 of 2')).toBeInTheDocument()
    await events.type(screen.getByLabelText('Current weight, kg'), '5')
    expect(
      screen.getByText('Enter a weight from 20 to 500 kg.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled()
    await events.clear(screen.getByLabelText('Current weight, kg'))
    await events.click(screen.getByRole('button', { name: 'Finish' }))

    expect(await screen.findByText('No programs yet')).toBeInTheDocument()
    expect(calls.some((call) => call.method === 'POST')).toBe(false)
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)
  })

  it('can be skipped and is not asked again', async () => {
    const { calls, events } = open('/workouts')

    await events.click(await screen.findByRole('button', { name: 'Skip' }))

    expect(await screen.findByText('No programs yet')).toBeInTheDocument()
    expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      completed_section_setups: ['workouts'],
    })
  })

  it('sends a member who set up the section to the section', async () => {
    open('/workouts/setup', { setUp: true })

    expect(
      await screen.findByRole('heading', { name: 'Your programs' }),
    ).toBeInTheDocument()
  })
})

describe('adding a program', () => {
  it('starts an uploaded file on the chosen days', async () => {
    const { calls, events } = open('/workouts', { setUp: true })

    await events.click(
      await screen.findByRole('link', { name: 'Add a program' }),
    )
    expect(
      screen.queryByRole('button', { name: /No program for now/ }),
    ).not.toBeInTheDocument()
    await events.upload(
      screen.getByTestId('program-file'),
      programFile(demoDefinition({ name: 'Drills', workouts_per_week: 2 })),
    )
    expect(
      screen.getByText('From the file my-program.json'),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Next' }))

    const start = screen.getByRole('button', { name: 'Start the program' })
    // Two days are suggested; a third makes too many.
    await events.click(screen.getByRole('button', { name: 'Sat' }))
    expect(start).toBeDisabled()
    await events.click(screen.getByRole('button', { name: 'Tue' }))
    await events.click(start)

    expect(
      await screen.findByRole('heading', { name: 'Drills' }),
    ).toBeInTheDocument()
    const sent = calls.find(
      (call) => call.method === 'POST' && call.path === '/api/v1/programs',
    )
    expect(sent?.body).toMatchObject({
      definition: { name: 'Drills' },
      weekdays: [4, 6],
    })
  })

  it('says when a file is not a program', async () => {
    const { events } = open('/workouts/new', { setUp: true })

    await events.upload(
      await screen.findByTestId('program-file'),
      programFile({ hello: 'world' }),
    )

    expect(
      screen.getByText('This file is not a LifeBase program.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  })

  it('says when the API turns the file down', async () => {
    fakeApi(
      demoUser(),
      combine(({ method, path }) => {
        if (method === 'POST' && path === '/api/v1/programs') {
          return new Response(
            JSON.stringify({
              error: { code: 'validation_error', details: [] },
            }),
            { status: 422, headers: { 'Content-Type': 'application/json' } },
          )
        }
        return undefined
      }, fakeSamplesAndWeights()),
    )
    const events = userEvent.setup()
    renderRoute('/workouts/new')

    await events.upload(
      await screen.findByTestId('program-file'),
      programFile(demoDefinition()),
    )
    await events.click(screen.getByRole('button', { name: 'Next' }))
    await events.click(
      screen.getByRole('button', { name: 'Start the program' }),
    )

    await waitFor(() =>
      expect(
        screen.getByText(
          'The file does not match the program format. Fix it and upload it again.',
        ),
      ).toBeInTheDocument(),
    )
  })
})
