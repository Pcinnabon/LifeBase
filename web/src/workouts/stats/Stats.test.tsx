import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProgramStats } from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { combine, demoProgram, fakePrograms } from '@/test/fakePrograms'
import { demoProgramStats, fakeStats } from '@/test/fakeStats'
import { fakeWeights } from '@/test/fakeWeights'
import { fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'
import { partText, rangeText } from '../statsFormat'

afterEach(() => {
  vi.unstubAllGlobals()
})

const program = demoProgram()
const other = demoProgram()

function open(
  path = '/workouts/stats',
  stats: ProgramStats[] = [
    demoProgramStats({ program_id: program.id }),
    demoProgramStats({
      program_id: other.id,
      name: 'Balance',
      done: 2,
      partial: 0,
      missed: { skipped_unable: 0, skipped_unwilling: 1, none: 1 },
      streak: { current: 0, best: 3 },
    }),
  ],
) {
  const calls = fakeApi(
    demoUser(),
    combine(
      fakeStats(stats),
      fakePrograms([program, other]),
      fakeWeights([{ date: '2026-03-01', weight_kg: 72.4 }]),
      fakeWorkouts([]),
    ),
  )
  return { calls, events: userEvent.setup(), ...renderRoute(path) }
}

const valueOf = (title: string) =>
  screen.getByText(title).closest('[data-slot="row"]') ??
  screen.getByText(title).parentElement!.parentElement!

describe('statistics', () => {
  it('say how regular the training was', async () => {
    open()
    // 6 of 9: the day the member could not train is left out.
    expect(
      await screen.findByRole('heading', { name: '67%' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        '6 of 9 sessions. 1 more when you couldn’t train is left out.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('February 25 – March 4')).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: 'Sessions by day' }),
    ).toHaveTextContent('6 sessions')
    expect(valueOf('Sets')).toHaveTextContent('104 / 120')
    expect(valueOf('Partly done')).toHaveTextContent('1')
    expect(valueOf('Home strength')).toHaveTextContent('2 / 5')
    expect(valueOf('No reason')).toHaveTextContent('1')
    expect(
      await screen.findByRole('link', { name: /^Weight/ }),
    ).toHaveTextContent('72.4 kg')
  })

  it('are chosen by period and activity, kept in the address', async () => {
    const { events, router } = open()
    await screen.findByRole('heading', { name: '67%' })
    await events.click(screen.getByRole('button', { name: 'Quarter' }))
    expect(
      await screen.findByRole('img', { name: 'Sessions by month' }),
    ).toBeInTheDocument()
    const [first] = within(
      screen.getByRole('group', { name: 'Activity' }),
    ).getAllByRole('button', { name: 'Home basics' })
    await events.click(first)
    await waitFor(() =>
      expect(router.state.location.search).toBe(
        `?period=quarter&program=${program.id}`,
      ),
    )
    expect(
      await screen.findByRole('heading', { name: '80%' }),
    ).toBeInTheDocument()
    // The weight is not about one activity.
    expect(
      screen.queryByRole('link', { name: /^Weight/ }),
    ).not.toBeInTheDocument()
  })

  it('offer all time when the period is empty', async () => {
    const { events } = open('/workouts/stats', [])
    expect(await screen.findByText('No data yet')).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'All time' }))
    expect(
      await screen.findByText('Statistics appear after the first session.'),
    ).toBeInTheDocument()
  })
})

describe('the dates of the statistics', () => {
  it('are short, with the year only where it is needed', () => {
    expect(partText('2026-03-02', 'day', 'en')).toBe('Mar 2')
    expect(partText('2026-03-01', 'month', 'en')).toBe('Mar')
    expect(partText('2026-03-01', 'month', 'en', true)).toBe('March 2026')
    // The language puts thin spaces around the dash.
    expect(
      rangeText('2025-12-03', '2026-03-04', 'en').replaceAll(/\s/g, ' '),
    ).toBe('Dec 3, 2025 – Mar 4, 2026')
  })
})
