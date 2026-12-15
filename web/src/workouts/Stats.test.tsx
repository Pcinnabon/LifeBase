import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoUser, fakeApi } from '@/test/fakeApi'
import {
  combine,
  demoPracticeProgram,
  demoProgram,
  fakePrograms,
} from '@/test/fakePrograms'
import { demoProgramStats, fakeStats } from '@/test/fakeStats'
import { fakeWeights } from '@/test/fakeWeights'
import { demoToday, fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'
import { partText, percentText } from './statsFormat'

// The chart is loaded on demand, which takes longer while every test file runs.
const CHART_WAIT = { timeout: 5000 }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const PRACTICE = demoProgramStats({
  program_id: '7d1c2a40-0000-4000-8000-000000000002',
  kind: 'practice',
  status: 'archived',
  name: 'Morning stretch',
  target_per_week: 7,
  done: 10,
  scheduled: 12,
  missed: {
    skipped_lazy: 0,
    skipped_sick: 0,
    skipped_busy: 0,
    rest: 0,
    none: 0,
  },
  completion: null,
  warmups_planned: 0,
  warmups_done: 0,
  streak: { current: 4, best: 9 },
})

function open(programs = [demoProgramStats(), PRACTICE]) {
  const calls = fakeApi(
    demoUser(),
    combine(
      fakeStats(programs),
      fakeWeights([
        { date: '2026-02-26', weight_kg: 82.5 },
        { date: '2026-03-03', weight_kg: 81.9 },
      ]),
      fakeWorkouts([demoToday()]),
      fakePrograms([demoProgram()]),
    ),
  )
  const events = userEvent.setup()
  renderRoute('/workouts/stats')
  return { calls, events }
}

describe('the statistics page', () => {
  it('shows the totals, each program and practice, and the weight', async () => {
    open()

    expect(
      await screen.findByRole('heading', { name: 'Statistics' }),
    ).toBeInTheDocument()
    const totals = (await screen.findByText('Workouts counted')).closest('dl')!
    const figure = (label: string) =>
      within(totals).getByText(label).nextElementSibling?.textContent
    expect(figure('Workouts counted')).toBe('4')
    expect(figure('Workouts missed')).toBe('1')
    expect(figure('Practice days counted')).toBe('10')
    expect(figure('Longest streak now')).toBe('4')

    const program = screen.getByRole('region', { name: 'Home strength' })
    expect(
      within(program).getByText('Target: 3 days a week'),
    ).toBeInTheDocument()
    expect(within(program).getByText('4 of 6')).toBeInTheDocument()
    expect(within(program).getByText('67%')).toBeInTheDocument()
    expect(within(program).getByText('52 of 60')).toBeInTheDocument()
    expect(within(program).getByText('4 of 5')).toBeInTheDocument()
    expect(within(program).getByText('2, best 5')).toBeInTheDocument()
    expect(within(program).getByText(/Sick/)).toHaveTextContent('Sick: 1')
    expect(
      within(program).getByRole('link', { name: 'Home strength' }),
    ).toHaveAttribute(
      'href',
      '/workouts/programs/7d1c2a40-0000-4000-8000-000000000001',
    )
    expect(
      await within(program).findByRole(
        'img',
        { name: 'Home strength by week' },
        CHART_WAIT,
      ),
    ).toBeInTheDocument()

    // The archived practice: no warmups, nothing missed, no completion yet.
    const practice = screen.getByRole('region', { name: /Morning stretch/ })
    expect(within(practice).getByText('Archived')).toBeInTheDocument()
    expect(within(practice).getByText('Days counted')).toBeInTheDocument()
    expect(within(practice).queryByText('Warmups')).not.toBeInTheDocument()
    expect(within(practice).getByText('No missed days.')).toBeInTheDocument()
    expect(within(practice).getByText('—')).toBeInTheDocument()

    expect(await screen.findByText('81.9 kg')).toBeInTheDocument()
    expect(screen.getByText('-0.6 kg in this period')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Body weight' })).toHaveAttribute(
      'href',
      '/workouts/weight',
    )
  })

  it('switches periods for the workouts and the weight', async () => {
    const { calls, events } = open()
    await screen.findByRole('region', { name: 'Home strength' })

    await events.click(screen.getByRole('button', { name: 'Year' }))

    expect(
      await screen.findByRole(
        'img',
        { name: 'Home strength by month' },
        CHART_WAIT,
      ),
    ).toBeInTheDocument()
    expect(
      calls.some((call) => call.path === '/api/v1/stats/workouts?period=year'),
    ).toBe(true)
    expect(
      calls.some(
        (call) => call.path === '/api/v1/stats/body-weight?period=year',
      ),
    ).toBe(true)
  })

  it('says when there is nothing in the period', async () => {
    open([])
    expect(
      await screen.findByText('No programs or practices in this period.'),
    ).toBeInTheDocument()
  })

  it('is opened from the section', async () => {
    fakeApi(
      demoUser(),
      combine(
        fakeWorkouts([demoToday()]),
        fakePrograms([demoProgram()]),
        fakeWeights(),
      ),
    )
    renderRoute('/workouts')
    expect(
      await screen.findByRole('link', { name: 'Statistics' }),
    ).toHaveAttribute('href', '/workouts/stats')
  })
})

describe('statistics formats', () => {
  it('names weeks and months', () => {
    expect(partText('2026-03-02', 'week', 'en')).toBe('Mar 2')
    expect(partText('2026-03-02', 'week', 'en', true)).toBe('Mar 2, 2026')
    expect(partText('2026-03-01', 'month', 'en')).toBe('Mar 26')
    expect(partText('2026-03-01', 'month', 'ru', true)).toBe(
      new Intl.DateTimeFormat('ru', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date('2026-03-01T00:00:00Z')),
    )
    expect(percentText(0.6667, 'en')).toBe('67%')
  })
})

describe("a program's statistics block", () => {
  it('shows the program on its page and switches the period', async () => {
    const program = demoProgram()
    const practice = demoPracticeProgram({
      id: '7d1c2a40-0000-4000-8000-0000000000aa',
    })
    const calls = fakeApi(
      demoUser(),
      combine(
        fakeStats([
          demoProgramStats({ program_id: program.id }),
          demoProgramStats({ program_id: practice.id, kind: 'practice' }),
        ]),
        fakeWorkouts([demoToday()]),
        fakePrograms([program, practice]),
      ),
    )
    const events = userEvent.setup()
    renderRoute(`/workouts/programs/${program.id}`)

    const block = await screen.findByRole('region', { name: 'Statistics' })
    expect(within(block).getByText('4 of 6')).toBeInTheDocument()
    expect(
      within(block).getByRole('link', { name: 'All statistics' }),
    ).toHaveAttribute('href', '/workouts/stats')
    await events.click(within(block).getByRole('button', { name: 'All time' }))
    expect(
      await screen.findByRole(
        'img',
        { name: 'Home strength by month' },
        CHART_WAIT,
      ),
    ).toBeInTheDocument()
    expect(
      calls.some(
        (call) =>
          call.path ===
          `/api/v1/stats/workouts?period=all&program_id=${program.id}`,
      ),
    ).toBe(true)
  })

  it('shows a practice on its page', async () => {
    const practice = demoPracticeProgram()
    fakeApi(
      demoUser(),
      combine(
        fakeStats([
          demoProgramStats({ program_id: practice.id, kind: 'practice' }),
        ]),
        fakeWorkouts([demoToday()]),
        fakePrograms([practice]),
      ),
    )
    renderRoute(`/workouts/programs/${practice.id}`)

    const block = await screen.findByRole('region', { name: 'Statistics' })
    expect(within(block).getByText('Days counted')).toBeInTheDocument()
  })
})
