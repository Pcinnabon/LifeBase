import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TodayProgram } from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { combine, demoProgram, fakePrograms } from '@/test/fakePrograms'
import { demoPractice, demoToday, fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  Object.defineProperty(navigator, 'vibrate', {
    value: () => true,
    configurable: true,
  })
})

afterEach(() => {
  Reflect.deleteProperty(document, 'visibilityState')
  Reflect.deleteProperty(navigator, 'serviceWorker')
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function open(today: TodayProgram[], path = '/workouts') {
  const calls = fakeApi(
    demoUser(),
    combine(fakeWorkouts(today), fakePrograms([demoProgram()])),
  )
  const events = userEvent.setup({
    advanceTimers: (ms) => vi.advanceTimersByTime(ms),
  })
  renderRoute(path)
  return { calls, events }
}

const item = (name: string) =>
  screen.getByRole('button', { name: `Done: ${name}` })

describe('practices on the day', () => {
  it('shows a practice next to the workouts with its streak', async () => {
    open([demoToday(), demoPractice({ streak: { current: 4, best: 6 } })])

    const today = await screen.findByRole('region', { name: 'Today' })
    expect(within(today).getByText('Day A · Push-ups')).toBeInTheDocument()
    expect(within(today).getByText('Morning routine')).toBeInTheDocument()
    expect(within(today).getByText('3 items')).toBeInTheDocument()
    expect(within(today).getByText('4 days in a row')).toBeInTheDocument()
    expect(
      within(today).getByRole('button', { name: 'Full version' }),
    ).toBeInTheDocument()
  })

  it('starts the short version', async () => {
    const { calls, events } = open([demoPractice()])

    await events.click(
      await screen.findByRole('button', { name: 'Short version' }),
    )

    expect(
      await screen.findByRole('heading', { name: 'Morning routine' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/^Short version/)).toBeInTheDocument()
    expect(screen.getByText('0 of 1 items')).toBeInTheDocument()
    const start = calls.find((call) => call.method === 'POST')
    expect(start?.body).toMatchObject({ version: 'short' })
  })

  it('offers one button without a short version, and on a day off', async () => {
    open([
      demoPractice({ has_short_version: false }),
      demoPractice({
        program_id: '00000000-0000-4000-9000-000000000098',
        name: 'Stretching',
        scheduled: false,
      }),
    ])

    expect(await screen.findByRole('button', { name: 'Start' })).toBeEnabled()
    expect(
      screen.getByText("Not on today's schedule · Next time", { exact: false }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Do it today anyway' }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('button', { name: 'Short version' }),
    ).toHaveLength(1)
  })

  it('ticks items off, runs a timer with no rest and finishes', async () => {
    const { calls, events } = open([demoPractice()])
    await events.click(
      await screen.findByRole('button', { name: 'Full version' }),
    )
    await screen.findByRole('heading', { name: 'Morning routine' })
    expect(screen.getByText('Checklist')).toBeInTheDocument()

    await events.click(item('Arm circles'))
    expect(item('Arm circles')).toHaveAttribute('aria-pressed', 'true')
    // A practice item has no rest after it.
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    await events.click(item('Squats'))
    await events.click(screen.getByRole('button', { name: 'Start the timer' }))
    // Five seconds to get into position, then the item's own time.
    expect(
      screen.getByRole('timer', { name: 'Get ready: Plank' }),
    ).toHaveTextContent('0:05')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_250)
    })
    expect(screen.getByRole('timer', { name: 'Plank' })).toHaveTextContent(
      '0:30',
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(31_000)
    })

    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByText('3 of 3 items')).toBeInTheDocument(),
    )
    await events.click(screen.getByRole('button', { name: 'Finish' }))
    await waitFor(() =>
      expect(
        calls.some(
          (call) =>
            call.method === 'PATCH' &&
            JSON.stringify(call.body) === '{"finished":true}',
        ),
      ).toBe(true),
    )
  })

  it('offers the bell, notifies and tells about a timer ended unseen', async () => {
    const showNotification = vi.fn(
      (_title: string, _options: { body: string }) => Promise.resolve(),
    )
    vi.stubGlobal('Notification', { permission: 'granted' })
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { ready: Promise.resolve({ showNotification }) },
      configurable: true,
    })
    localStorage.setItem('lifebase.restNotifications', 'on')
    const { events } = open([demoPractice()])
    await events.click(
      await screen.findByRole('button', { name: 'Full version' }),
    )
    await screen.findByRole('heading', { name: 'Morning routine' })

    await events.click(screen.getByRole('button', { name: 'Start the timer' }))
    // The same bell as in a workout's rest.
    expect(
      screen.getByRole('button', {
        name: 'Notify about timer signals while the app is in the background',
      }),
    ).toHaveAttribute('aria-pressed', 'true')
    Object.defineProperty(document, 'visibilityState', {
      value: 'hidden',
      configurable: true,
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_250)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(31_000)
    })
    await waitFor(() =>
      expect(
        showNotification.mock.calls.map(([title, options]) => [
          title,
          options.body,
        ]),
      ).toEqual([
        ['Plank', '0:30'],
        ['Plank: done', 'Time is up'],
      ]),
    )
    Reflect.deleteProperty(document, 'visibilityState')
    document.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        /Timer ended \d+ s ago/,
      ),
    )
  })

  it('asks before finishing under 70%', async () => {
    const { events } = open([demoPractice()])
    await events.click(
      await screen.findByRole('button', { name: 'Full version' }),
    )
    await screen.findByRole('heading', { name: 'Morning routine' })

    await events.click(item('Arm circles'))
    await events.click(screen.getByRole('button', { name: 'Finish' }))

    expect(
      await screen.findByRole('heading', {
        name: 'Finish with fewer than 70% of items?',
      }),
    ).toBeInTheDocument()
  })

  it('puts practices on the home page card', async () => {
    open(
      [
        demoToday(),
        demoPractice(),
        demoPractice({
          program_id: '00000000-0000-4000-9000-000000000098',
          name: 'Stretching',
          scheduled: false,
        }),
      ],
      '/',
    )

    expect(
      await screen.findByText('Today: Morning routine'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Stretching: next time March 6, 2026'),
    ).toBeInTheDocument()
  })
})
