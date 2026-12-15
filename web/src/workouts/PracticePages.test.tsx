import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProgramResponse } from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import {
  combine,
  demoPracticeDefinition,
  demoPracticeProgram,
  demoProgram,
  fakePrograms,
  fakeSamplesAndWeights,
} from '@/test/fakePrograms'
import { fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'
import { draftDefinition, EMPTY_ITEM } from './practiceChoice'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function open(path: string, programs: ProgramResponse[] = []) {
  const calls = fakeApi(
    demoUser({ completed_section_setups: ['workouts'] }),
    combine(fakePrograms(programs), fakeSamplesAndWeights(), fakeWorkouts([])),
  )
  const events = userEvent.setup()
  renderRoute(path)
  return { calls, events }
}

const started = (calls: { method: string; path: string; body: unknown }[]) =>
  calls.find(
    (call) => call.method === 'POST' && call.path === '/api/v1/programs',
  )

describe('practices in the section', () => {
  it('lists the practices apart from the programs', async () => {
    open('/workouts', [
      demoProgram(),
      demoPracticeProgram({ streak: { current: 3, best: 5 } }),
    ])

    const practices = await screen.findByRole('region', { name: 'Practices' })
    expect(
      await within(practices).findByText('Sample stretching'),
    ).toBeInTheDocument()
    expect(within(practices).getByText('3 days in a row')).toBeInTheDocument()
    const programs = screen.getByRole('region', { name: 'Your programs' })
    expect(within(programs).queryByText('Sample stretching')).toBeNull()
    expect(
      within(practices).getByRole('link', { name: 'Add a practice' }),
    ).toHaveAttribute('href', '/workouts/practices/new')
  })

  it('suggests practices when there are none', async () => {
    open('/workouts')

    const practices = await screen.findByRole('region', { name: 'Practices' })
    expect(
      within(practices).getByText(/Short checklists on their own days/),
    ).toBeInTheDocument()
  })
})

describe('adding a practice', () => {
  it('starts a sample on every day', async () => {
    const { calls, events } = open('/workouts/practices/new')

    await events.click(
      await screen.findByRole('button', { name: /Sample stretching/ }),
    )
    // Workout programs are not offered here.
    expect(screen.queryByRole('button', { name: /Sample at home/ })).toBeNull()
    await events.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('Choose any days.')).toBeInTheDocument()
    await events.click(
      screen.getByRole('button', { name: 'Start the practice' }),
    )

    expect(
      await screen.findByRole('heading', { name: 'Sample stretching' }),
    ).toBeInTheDocument()
    expect(started(calls)?.body).toMatchObject({
      definition: { format: 'lifebase.practice', name: 'Sample stretching' },
      weekdays: [1, 2, 3, 4, 5, 6, 7],
    })
    expect(screen.getByText('No streak yet.')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /Full version/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /Short version/ }),
    ).toBeInTheDocument()
  })

  it('needs at least one day', async () => {
    const { events } = open('/workouts/practices/new')
    await events.click(
      await screen.findByRole('button', { name: /Sample stretching/ }),
    )
    await events.click(screen.getByRole('button', { name: 'Next' }))

    for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) {
      await events.click(screen.getByRole('button', { name: day }))
    }

    expect(
      screen.getByRole('button', { name: 'Start the practice' }),
    ).toBeDisabled()
  })

  it('makes a practice in the editor', async () => {
    const { calls, events } = open('/workouts/practices/new')

    await events.click(
      await screen.findByRole('button', { name: /Make your own/ }),
    )
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    await events.type(screen.getByLabelText('Name'), 'Evening')
    await events.type(screen.getAllByLabelText('What to do')[0], 'Neck rolls')
    await events.type(screen.getAllByLabelText('Times')[0], '5')
    await events.click(screen.getAllByLabelText('Each side')[0])
    await events.click(screen.getAllByLabelText('In the short version')[0])
    await events.click(screen.getByRole('button', { name: 'Add an item' }))
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    expect(
      screen.getByText(
        'Each item needs a name and a number of times or seconds.',
      ),
    ).toBeInTheDocument()
    await events.type(screen.getAllByLabelText('What to do')[1], 'Plank')
    await events.type(screen.getAllByLabelText('Seconds')[1], '30')
    await events.type(screen.getAllByLabelText('Tip')[1], 'Straight back')
    await events.click(screen.getByRole('button', { name: 'Next' }))
    await events.click(
      screen.getByRole('button', { name: 'Start the practice' }),
    )

    await screen.findByRole('heading', { name: 'Evening' })
    expect(started(calls)?.body).toMatchObject({
      definition: {
        format: 'lifebase.practice',
        name: 'Evening',
        items: [
          { name: 'Neck rolls', dose: { reps_min: 5, per_side: true } },
          {
            name: 'Plank',
            tip: 'Straight back',
            dose: { duration_seconds: 30 },
          },
        ],
        short_items: [{ name: 'Neck rolls' }],
      },
    })
  })

  it('removes an item in the editor', async () => {
    const { events } = open('/workouts/practices/new')
    await events.click(
      await screen.findByRole('button', { name: /Make your own/ }),
    )
    await events.click(screen.getByRole('button', { name: 'Add an item' }))

    await events.click(screen.getByRole('button', { name: 'Remove item 2' }))

    expect(screen.getAllByLabelText('What to do')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Remove item 1' })).toBeNull()
  })

  it('starts an uploaded file and refuses another kind of file', async () => {
    const { calls, events } = open('/workouts/practices/new')
    const input = await screen.findByTestId('practice-file')

    await events.upload(
      input,
      new File([JSON.stringify({ format: 'lifebase.program' })], 'x.json'),
    )
    expect(
      screen.getByText('This file is not a LifeBase practice.'),
    ).toBeInTheDocument()
    await events.upload(
      input,
      new File(
        [JSON.stringify(demoPracticeDefinition({ name: 'From a file' }))],
        'mine.json',
      ),
    )
    expect(screen.getByText('From the file mine.json')).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Next' }))
    await events.click(
      screen.getByRole('button', { name: 'Start the practice' }),
    )

    await screen.findByRole('heading', { name: 'From a file' })
    expect(started(calls)?.body).toMatchObject({
      definition: { name: 'From a file' },
    })
  })
})

describe("a practice's page", () => {
  it('archives a practice with its own texts', async () => {
    const practice = demoPracticeProgram({ streak: { current: 2, best: 9 } })
    const { events } = open(`/workouts/programs/${practice.id}`, [practice])

    expect(
      await screen.findByRole('heading', { name: 'Sample stretching' }),
    ).toBeInTheDocument()
    expect(screen.getByText('2 days in a row')).toBeInTheDocument()
    expect(screen.getByText('Best: 9 days in a row')).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Archive' }))
    expect(
      screen.getByRole('heading', { name: 'Archive this practice?' }),
    ).toBeInTheDocument()
    await events.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Archive',
      }),
    )

    await waitFor(() =>
      expect(screen.getByText('Archived')).toBeInTheDocument(),
    )
  })

  it('changes its days to any number of days', async () => {
    const practice = demoPracticeProgram()
    const { calls, events } = open(`/workouts/programs/${practice.id}`, [
      practice,
    ])
    await events.click(
      await screen.findByRole('button', { name: 'Change days' }),
    )
    const dialog = screen.getByRole('dialog')

    for (const day of ['Tue', 'Thu', 'Sat', 'Sun']) {
      await events.click(within(dialog).getByRole('button', { name: day }))
    }
    await events.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(calls.find((call) => call.method === 'PATCH')?.body).toMatchObject(
        { weekdays: [1, 3, 5] },
      ),
    )
  })
})

describe('the editor checklist', () => {
  const item = { ...EMPTY_ITEM, name: 'Squats', reps: '10' }

  it('makes a document only when every item is complete', () => {
    expect(draftDefinition({ name: ' ', items: [item] })).toBeNull()
    expect(draftDefinition({ name: 'A', items: [] })).toBeNull()
    expect(
      draftDefinition({ name: 'A', items: [{ ...item, reps: '0' }] }),
    ).toBeNull()
    expect(
      draftDefinition({ name: 'A', items: [{ ...item, reps: 'ten' }] }),
    ).toBeNull()
    expect(
      draftDefinition({ name: 'A', items: [{ ...item, reps: '' }] }),
    ).toBeNull()
    expect(draftDefinition({ name: ' A ', items: [item] })).toMatchObject({
      name: 'A',
      items: [
        { name: 'Squats', dose: { reps_min: 10, duration_seconds: null } },
      ],
      short_items: [],
    })
  })
})
