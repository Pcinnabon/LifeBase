import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CalendarEntry, ProgramResponse } from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { CALENDAR_TODAY, demoEntry, fakeCalendar } from '@/test/fakeCalendar'
import {
  combine,
  demoPracticeProgram,
  demoProgram,
  fakePrograms,
} from '@/test/fakePrograms'
import { renderRoute } from '@/test/render'
import { monthDays, shiftMonth } from './calendarDates'

const PROGRAM = demoProgram()
const ID = PROGRAM.id

function entries(): CalendarEntry[] {
  return [
    demoEntry('2026-03-02', 'done', { program_id: ID }),
    demoEntry('2026-03-03', 'missed', { program_id: ID }),
    demoEntry('2026-03-04', 'planned', { program_id: ID }),
    demoEntry('2026-03-06', 'planned', { program_id: ID }),
  ]
}

function open(
  width: 'wide' | 'narrow' = 'wide',
  path = '/workouts/calendar',
  extra: { entries: CalendarEntry[]; programs: ProgramResponse[] } = {
    entries: [],
    programs: [],
  },
) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: width === 'wide' && query.includes('min-width'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }))
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date(`${CALENDAR_TODAY}T12:00:00Z`),
  })
  const calls = fakeApi(
    demoUser(),
    combine(
      fakeCalendar([...entries(), ...extra.entries]),
      fakePrograms([PROGRAM, ...extra.programs]),
    ),
  )
  const events = userEvent.setup()
  renderRoute(path)
  return { calls, events }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('calendar dates', () => {
  it('covers a month with whole weeks from Monday', () => {
    const days = monthDays('2026-03')
    expect(days[0]).toBe('2026-02-23')
    expect(days.at(-1)).toBe('2026-04-05')
    expect(days).toHaveLength(42)
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  })
})

describe('the workout calendar', () => {
  it('shows the month with statuses and today chosen', async () => {
    const { calls } = open()

    const grid = await screen.findByRole('grid', { name: 'March 2026' })
    expect(
      await within(grid).findByRole('gridcell', { name: 'Mon, March 2: Done' }),
    ).toBeInTheDocument()
    expect(
      within(grid).getByRole('gridcell', { name: 'Tue, March 3: Missed' }),
    ).toBeInTheDocument()
    expect(
      within(grid).getByRole('gridcell', { name: 'Wed, March 4: Planned' }),
    ).toHaveAttribute('aria-selected', 'true')
    expect(
      calls.some((call) =>
        call.path.startsWith(
          '/api/v1/workouts/calendar?from=2026-02-23&to=2026-04-05',
        ),
      ),
    ).toBe(true)
  })

  it('gives a missed day a reason, clears it and logs it as done', async () => {
    const { calls, events } = open()
    await events.click(
      await screen.findByRole('gridcell', { name: 'Tue, March 3: Missed' }),
    )
    const day = screen.getByRole('region', { name: 'Tue, March 3' })

    await events.click(within(day).getByRole('button', { name: 'I can’t' }))
    expect(
      await screen.findByRole('gridcell', { name: 'Tue, March 3: I can’t' }),
    ).toBeInTheDocument()
    expect(
      within(day).getByRole('button', { name: 'I can’t' }),
    ).toHaveAttribute('aria-pressed', 'true')
    // Tapping the chosen reason again clears it.
    await events.click(within(day).getByRole('button', { name: 'I can’t' }))
    await screen.findByRole('gridcell', { name: 'Tue, March 3: Missed' })
    await events.click(
      within(day).getByRole('button', { name: 'Done, just not logged' }),
    )

    expect(
      await screen.findByRole('gridcell', { name: 'Tue, March 3: Done' }),
    ).toBeInTheDocument()
    const bodies = calls
      .filter((call) => call.method === 'POST')
      .map((call) => JSON.stringify(call.body))
    expect(bodies[0]).toBe(
      JSON.stringify({
        from: '2026-03-03',
        to: '2026-03-03',
        status: 'skipped_unable',
        program_id: ID,
      }),
    )
    expect(bodies[1]).toContain('"status":null')
    expect(bodies[2]).toContain('"day":"2026-03-03"')
  })

  it('opens a logged workout and shows days without plans', async () => {
    const { events } = open()
    await events.click(
      await screen.findByRole('gridcell', { name: 'Mon, March 2: Done' }),
    )
    const day = screen.getByRole('region', { name: 'Mon, March 2' })
    expect(within(day).getByRole('link', { name: 'Open' })).toHaveAttribute(
      'href',
      '/workouts/sessions/s-2026-03-02',
    )
    expect(
      within(day).queryByRole('button', { name: 'I can’t' }),
    ).not.toBeInTheDocument()

    await events.click(screen.getByRole('gridcell', { name: 'Thu, March 5' }))
    expect(
      screen.getByText('No workout planned on this day.'),
    ).toBeInTheDocument()
  })

  it("names a practice's day by its version", async () => {
    const practice = demoPracticeProgram()
    const { events } = open('wide', '/workouts/calendar', {
      programs: [practice],
      entries: [
        demoEntry('2026-03-02', 'done', {
          program_id: practice.id,
          kind: 'practice',
          day_type_name: 'Sample stretching',
          variant_name: 'short',
          variant_index: 1,
        }),
      ],
    })

    await events.click(
      await screen.findByRole('gridcell', { name: /^Mon, March 2:/ }),
    )

    const day = screen.getByRole('region', { name: 'Mon, March 2' })
    expect(within(day).getByText('Sample stretching')).toBeInTheDocument()
    expect(within(day).getByText('Done · Short version')).toBeInTheDocument()
  })

  it('moves between months', async () => {
    const { events } = open()
    await screen.findByRole('grid', { name: 'March 2026' })

    await events.click(screen.getByRole('button', { name: 'Next month' }))
    expect(
      await screen.findByRole('grid', { name: 'April 2026' }),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Previous month' }))
    await events.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(
      await screen.findByRole('grid', { name: 'February 2026' }),
    ).toBeInTheDocument()
  })

  it('shows weeks as a list on a phone and switches views', async () => {
    const { events } = open('narrow')

    const row = await screen.findByRole('button', { name: /Tue, March 3/ })
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    await events.click(row)
    const day = screen.getByRole('region', { name: 'Tue, March 3' })
    expect(
      within(day).getByRole('button', { name: 'Don’t feel like it' }),
    ).toBeInTheDocument()

    await events.click(screen.getByRole('button', { name: 'Month' }))
    expect(screen.getByRole('grid', { name: 'March 2026' })).toBeInTheDocument()
  })

  it('says so when a month has no plans', async () => {
    open('narrow', '/workouts/calendar?month=2025-01')

    expect(
      await screen.findByText('No workouts planned this month.'),
    ).toBeInTheDocument()
  })

  it('marks a period', async () => {
    const { calls, events } = open()
    await events.click(
      await screen.findByRole('button', { name: 'Mark a period' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Mark a period' })

    const from = within(dialog).getByLabelText('From')
    await events.clear(from)
    await events.type(from, '2026-03-01')
    await events.selectOptions(
      within(dialog).getByLabelText('Reason'),
      'Don’t feel like it',
    )
    await events.click(within(dialog).getByRole('button', { name: 'Mark' }))

    expect(
      await screen.findByRole('gridcell', {
        name: 'Tue, March 3: Don’t feel like it',
      }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      calls.some(
        (call) =>
          call.path === '/api/v1/sessions/bulk-status' &&
          JSON.stringify(call.body) ===
            JSON.stringify({
              from: '2026-03-01',
              to: '2026-03-04',
              status: 'skipped_unwilling',
              program_id: null,
            }),
      ),
    ).toBe(true)
  })
})
