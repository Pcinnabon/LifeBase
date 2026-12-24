import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CalendarEntry, CalendarStatus } from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { CALENDAR_TODAY, demoEntry, fakeCalendar } from '@/test/fakeCalendar'
import {
  combine,
  demoProgram,
  demoRoutine,
  fakePrograms,
} from '@/test/fakePrograms'
import { fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'
import { isMonth, monthDays, shiftMonth } from '../calendarDates'
import { lookOf } from './month'

const program = demoProgram()
const routine = demoProgram({
  document: demoRoutine(),
  weekdays: [1, 2, 3, 4, 5, 6, 7],
})

const ofProgram = (day: string, status: CalendarStatus) =>
  demoEntry(day, status, { program_id: program.id })
const ofRoutine = (day: string, status: CalendarStatus) =>
  demoEntry(day, status, {
    program_id: routine.id,
    program_name: 'Morning routine',
    workout_name: status === 'missed' ? null : 'Morning routine',
    letter_index: null,
  })

const ENTRIES = [
  ofProgram('2026-03-02', 'done'),
  ofRoutine('2026-03-02', 'missed'),
  ofProgram('2026-03-03', 'missed'),
  ofProgram(CALENDAR_TODAY, 'planned'),
  ofProgram('2026-03-06', 'planned'),
]

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date(`${CALENDAR_TODAY}T12:00:00Z`),
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function open(
  path = '/workouts/calendar',
  entries: CalendarEntry[] = ENTRIES,
  programs = [program, routine],
) {
  const calls = fakeApi(
    demoUser(),
    combine(fakeCalendar(entries), fakePrograms(programs), fakeWorkouts([])),
  )
  return { calls, events: userEvent.setup(), ...renderRoute(path) }
}

const day = (name: string) => screen.findByRole('button', { name })
const dialog = async (name: string) =>
  within(await screen.findByRole('dialog', { name }))
const posts = (calls: ReturnType<typeof fakeApi>) =>
  calls.filter(({ method }) => method === 'POST').map(({ body }) => body)

describe('calendar dates', () => {
  it('cover a month with whole weeks from Monday', () => {
    const days = monthDays('2026-03')
    expect(days[0]).toBe('2026-02-23')
    expect(days.at(-1)).toBe('2026-04-05')
    expect(days).toHaveLength(42)
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(isMonth('2026-13')).toBe(false)
  })
})

describe('the look of a day', () => {
  it.each<[CalendarStatus[], ReturnType<typeof lookOf>]>([
    [[], null],
    [['done'], 'done'],
    [['done', 'skipped_unable'], 'done'],
    [['done', 'planned'], 'part'],
    [['done', 'partial'], 'part'],
    [['open'], 'part'],
    [['done', 'missed'], 'miss'],
    [['partial', 'skipped_unwilling'], 'miss'],
    [['planned', 'skipped_unable'], 'plan'],
    [['skipped_unable'], 'cant'],
  ])('of %j is %s', (statuses, look) => {
    expect(
      lookOf(statuses.map((status) => ofProgram(CALENDAR_TODAY, status))),
    ).toBe(look)
  })
})

describe('the calendar', () => {
  it('opens at today and keeps the chosen day in the address', async () => {
    const { events, router } = open()
    expect(await day('March 4, Planned')).toHaveAttribute(
      'aria-current',
      'date',
    )
    expect(
      await screen.findByRole('link', { name: /^Home basics/ }),
    ).toHaveTextContent('Not logged yet · Upper body A')
    // Several activities on one day: the missed one decides how it looks.
    await events.click(await day('March 2, Missed'))
    expect(
      screen.getByRole('heading', { name: 'Monday, March 2' }),
    ).toBeInTheDocument()
    expect(router.state.location.search).toBe('?month=2026-03&day=2026-03-02')
    const done = screen.getByRole('link', { name: /^Home basics/ })
    expect(done).toHaveTextContent('Upper body A · 5 of 5 · Counted')
    expect(done).toHaveAttribute('href', '/workouts/sessions/s-2026-03-02')
    await events.click(await day('March 6, Planned'))
    expect(screen.getByRole('link', { name: /^Home basics/ })).toHaveAttribute(
      'href',
      `/workouts/programs/${program.id}`,
    )
  })

  it('goes from month to month', async () => {
    const { calls, events } = open()
    await day('March 4, Planned')
    await events.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(
      await screen.findByRole('group', { name: 'February 2026' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Nothing on this day.')).toBeInTheDocument()
    expect(
      calls.some(({ path }) => path.includes('from=2026-02-01&to=2026-02-28')),
    ).toBe(true)
  })

  it('takes a reason for a missed day and takes it away', async () => {
    const { calls, events } = open('/workouts/calendar?day=2026-03-03')
    const row = async () =>
      screen.findByRole('button', { name: /^Home basics/ })
    expect(await row()).toHaveTextContent('Missed · Add a reason')
    await events.click(await row())
    const sheet = await dialog('Home basics\u00a0· March 3')
    await events.click(sheet.getByRole('button', { name: /^I can’t/ }))
    await waitFor(async () =>
      expect(await row()).toHaveTextContent('Missed · Can’t'),
    )
    expect(await day('March 3, Can’t')).toBeInTheDocument()
    await events.click(await row())
    await events.click(
      (await dialog('Home basics\u00a0· March 3')).getByRole('button', {
        name: /^I can’t/,
      }),
    )
    await waitFor(async () =>
      expect(await row()).toHaveTextContent('Missed · Add a reason'),
    )
    expect(posts(calls)).toEqual(
      ['skipped_unable', null].map((status) => ({
        from: '2026-03-03',
        to: '2026-03-03',
        program_id: program.id,
        status,
      })),
    )
  })

  it('logs a workout that was done but not marked', async () => {
    const { calls, events } = open('/workouts/calendar?day=2026-03-03')
    await events.click(
      await screen.findByRole('button', { name: /^Home basics/ }),
    )
    const sheet = await dialog('Home basics\u00a0· March 3')
    await events.click(
      sheet.getByRole('button', { name: 'Done, just not logged' }),
    )
    expect(await day('March 3, Counted')).toBeInTheDocument()
    expect(posts(calls)).toEqual([
      {
        id: expect.any(String),
        program_id: program.id,
        day: '2026-03-03',
      },
    ])
  })
})

describe('a period', () => {
  const setDate = (field: HTMLElement, value: string) =>
    fireEvent.change(field, { target: { value } })

  it('gets one reason for every missed day in it', async () => {
    const { calls, events } = open('/workouts/calendar?day=2026-03-02')
    await events.click(
      await screen.findByRole('button', { name: 'Mark a period' }),
    )
    const sheet = await dialog('Mark a period')
    setDate(sheet.getByLabelText('Through'), '2026-03-04')
    expect(
      await sheet.findByText('Reason for 3 missed days'),
    ).toBeInTheDocument()
    await events.click(sheet.getByRole('button', { name: 'Home basics' }))
    expect(
      await sheet.findByText('Reason for 2 missed days'),
    ).toBeInTheDocument()
    await events.click(
      sheet.getByRole('button', { name: 'I don’t feel like it' }),
    )
    await events.click(sheet.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('2 days marked')).toBeInTheDocument()
    expect(posts(calls)).toEqual([
      {
        from: '2026-03-02',
        to: '2026-03-04',
        program_id: program.id,
        status: 'skipped_unwilling',
      },
    ])
  })

  it('says what is wrong with the dates', async () => {
    const { events } = open()
    await events.click(
      await screen.findByRole('button', { name: 'Mark a period' }),
    )
    const sheet = await dialog('Mark a period')
    const [from, to] = [
      sheet.getByLabelText('From'),
      sheet.getByLabelText('Through'),
    ]
    const status = () => sheet.getByRole('status')
    expect(from).toHaveValue(CALENDAR_TODAY)
    setDate(to, '')
    expect(status()).toHaveTextContent('Choose both dates.')
    setDate(to, '2026-03-01')
    expect(status()).toHaveTextContent('The period ends before it starts.')
    setDate(to, '2026-03-09')
    expect(status()).toHaveTextContent('Only days up to today can be marked.')
    setDate(to, CALENDAR_TODAY)
    setDate(from, '2024-01-01')
    expect(status()).toHaveTextContent('Choose a year at most.')
    setDate(from, '2026-03-01')
    setDate(to, '2026-03-01')
    expect(
      await sheet.findByText('No missed days in this period'),
    ).toBeInTheDocument()
    expect(sheet.getByRole('button', { name: 'Apply' })).toBeDisabled()
  })
})
