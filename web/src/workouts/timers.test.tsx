import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { combine, demoProgram, fakePrograms } from '@/test/fakePrograms'
import { demoPlanned, demoToday, fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'
import {
  clockText,
  restSeconds,
  secondsLeft,
  PREPARE_SECONDS,
  SIGNAL_VIBRATION_MS,
  setSteps,
  SWITCH_SECONDS,
} from './timer'

describe('timer helpers', () => {
  it('starts a timed set with a pause and splits one done on each side', () => {
    const prepare = { kind: 'prepare', seconds: PREPARE_SECONDS, side: null }
    expect(setSteps({ duration_seconds: 30, note: '' })).toEqual([
      prepare,
      { kind: 'work', seconds: 30, side: null },
    ])
    expect(
      setSteps({ duration_seconds: 20, per_side: true, note: '' }),
    ).toEqual([
      prepare,
      { kind: 'work', seconds: 20, side: 1 },
      { kind: 'switch', seconds: SWITCH_SECONDS, side: null },
      { kind: 'work', seconds: 20, side: 2 },
    ])
  })

  it('formats and counts time', () => {
    expect(clockText(65)).toBe('1:05')
    expect(clockText(0)).toBe('0:00')
    expect(secondsLeft(10_500, 10_000)).toBe(1)
    expect(secondsLeft(10_000, 12_000)).toBe(0)
    expect(restSeconds({ sets: 1, reps_min: 5, note: '' })).toBe(90)
    expect(
      restSeconds({ sets: 1, reps_min: 5, rest_seconds: 45, note: '' }),
    ).toBe(45)
  })
})

describe('timers in a workout', () => {
  const vibrate = vi.fn<(pattern: number | number[]) => boolean>(() => true)

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    Object.defineProperty(navigator, 'vibrate', {
      value: vibrate,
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
    vibrate.mockClear()
  })

  async function startWorkout() {
    const planned = demoPlanned()
    planned.exercises[1].load.per_side = true
    planned.warmup.push({
      name: 'Dead hang',
      tip: '',
      dose: { duration_seconds: 20, note: '' },
    })
    const calls = fakeApi(
      demoUser(),
      combine(
        fakeWorkouts([demoToday({ next_workout: planned })]),
        fakePrograms([demoProgram()]),
      ),
    )
    const events = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    })
    renderRoute('/workouts')
    await events.click(
      await screen.findByRole('button', { name: 'Start workout' }),
    )
    await screen.findByRole('heading', { name: 'Day A · Push-ups' })
    return { calls, events }
  }

  const wait = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms)
    })

  it('starts a rest after a set, adds time and signals the end', async () => {
    const { events } = await startWorkout()

    await events.click(screen.getByRole('button', { name: 'Set 1 of 3' }))

    const timer = screen.getByRole('timer', { name: 'Rest' })
    expect(within(timer).getByText('1:30')).toBeInTheDocument()
    await events.click(within(timer).getByRole('button', { name: '+30 s' }))
    expect(within(timer).getByText('2:00')).toBeInTheDocument()
    await wait(60_000)
    expect(within(timer).getByText('1:00')).toBeInTheDocument()
    await wait(61_000)

    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    expect(vibrate).toHaveBeenCalledTimes(1)
    // Over a second, or Android drops it with touch vibration turned off.
    expect(vibrate).toHaveBeenCalledWith(SIGNAL_VIBRATION_MS)
    expect(SIGNAL_VIBRATION_MS).toBeGreaterThan(1000)
  })

  it('stops a rest', async () => {
    const { events } = await startWorkout()
    await events.click(screen.getByRole('button', { name: 'Set 1 of 3' }))

    await events.click(screen.getByRole('button', { name: 'Stop' }))

    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
  })

  it('runs a timed set on each side, ticks it off and rests', async () => {
    const { calls, events } = await startWorkout()

    await events.click(screen.getByRole('button', { name: 'Start set 1' }))

    expect(
      screen.getByRole('timer', { name: 'Get ready: Plank' }),
    ).toHaveTextContent('0:05')
    expect(vibrate).not.toHaveBeenCalled()
    await wait(PREPARE_SECONDS * 1000 + 250)
    expect(vibrate).toHaveBeenCalledTimes(1)
    expect(
      screen.getByRole('timer', { name: 'Plank, side 1' }),
    ).toHaveTextContent('0:30')
    await wait(30_500)
    expect(
      screen.getByRole('timer', { name: 'Switch sides' }),
    ).toBeInTheDocument()
    await wait(SWITCH_SECONDS * 1000)
    expect(
      screen.getByRole('timer', { name: 'Plank, side 2' }),
    ).toBeInTheDocument()
    await wait(30_000)

    expect(screen.getByRole('timer', { name: 'Rest' })).toBeInTheDocument()
    await waitFor(() =>
      expect(
        within(screen.getByRole('group', { name: 'Sets of Plank' })).getByRole(
          'button',
          { name: 'Set 1 of 2' },
        ),
      ).toHaveAttribute('aria-pressed', 'true'),
    )
    expect(
      calls.some(
        (call) =>
          call.method === 'PUT' &&
          JSON.stringify(call.body) ===
            '{"sets":[{"exercise":1,"set":0,"done":true}]}',
      ),
    ).toBe(true)
    expect(screen.getByRole('button', { name: 'Start set 2' })).toBeEnabled()
    expect(vibrate).toHaveBeenCalledTimes(4)
  })

  it('runs a timed warmup item and ticks it off without a rest', async () => {
    const { calls, events } = await startWorkout()
    const warmup = screen.getByRole('region', { name: 'Warmup' })
    // Only the timed item has a timer.
    expect(
      within(warmup).getAllByRole('button', { name: 'Start the timer' }),
    ).toHaveLength(1)

    await events.click(
      within(warmup).getByRole('button', { name: 'Start the timer' }),
    )
    expect(
      screen.getByRole('timer', { name: 'Get ready: Dead hang' }),
    ).toHaveTextContent('0:05')
    await wait(PREPARE_SECONDS * 1000 + 250)
    expect(screen.getByRole('timer', { name: 'Dead hang' })).toHaveTextContent(
      '0:20',
    )
    await wait(20_500)

    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    await waitFor(() =>
      expect(
        within(warmup).getByRole('button', { name: 'Done: Dead hang' }),
      ).toHaveAttribute('aria-pressed', 'true'),
    )
    expect(
      calls.some(
        (call) =>
          call.method === 'PATCH' &&
          JSON.stringify(call.body) === '{"warmup_done":[1]}',
      ),
    ).toBe(true)
    expect(
      within(warmup).queryByRole('button', { name: 'Start the timer' }),
    ).not.toBeInTheDocument()
  })

  function setVisibility(state: DocumentVisibilityState) {
    Object.defineProperty(document, 'visibilityState', {
      value: state,
      configurable: true,
    })
    document.dispatchEvent(new Event('visibilitychange'))
  }

  it('tells how long ago a rest ended while the page was away', async () => {
    const { events } = await startWorkout()
    await events.click(screen.getByRole('button', { name: 'Set 1 of 3' }))

    setVisibility('hidden')
    await wait(90_500)
    expect(vibrate).toHaveBeenCalledTimes(1)
    await wait(42_000)
    setVisibility('visible')

    // The note is already there; wait for the return to refresh its time.
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        /Rest ended 4[23] s ago/,
      )
    })
    const note = screen.getByRole('status')
    await events.click(within(note).getByRole('button', { name: 'OK' }))
    expect(screen.queryByText(/Rest ended/)).not.toBeInTheDocument()
  })

  it('notices a rest that ended while the page was frozen', async () => {
    const { events } = await startWorkout()
    await events.click(screen.getByRole('button', { name: 'Set 1 of 3' }))

    // A frozen page runs no timers: the clock jumps on without them.
    vi.setSystemTime(Date.now() + 200_000)
    await wait(250)

    expect(screen.getByRole('status')).toHaveTextContent('Rest ended 1 min ago')
    // The next timer replaces the note.
    await events.click(screen.getByRole('button', { name: 'Set 2 of 3' }))
    expect(screen.queryByText(/Rest ended/)).not.toBeInTheDocument()
    expect(screen.getByRole('timer', { name: 'Rest' })).toBeInTheDocument()
  })

  it('shows no note for a rest that ended in view', async () => {
    const { events } = await startWorkout()
    await events.click(screen.getByRole('button', { name: 'Set 1 of 3' }))
    await wait(91_000)
    expect(screen.queryByText(/Rest ended/)).not.toBeInTheDocument()
  })

  it('notifies about every signal of a timed set and the rest, if asked', async () => {
    const showNotification = vi.fn(
      (_title: string, _options: { body: string }) => Promise.resolve(),
    )
    vi.stubGlobal('Notification', {
      permission: 'default',
      requestPermission: () => Promise.resolve('granted'),
    })
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { ready: Promise.resolve({ showNotification }) },
      configurable: true,
    })
    const { events } = await startWorkout()
    await events.click(screen.getByRole('button', { name: 'Set 1 of 3' }))

    const bell = screen.getByRole('button', {
      name: 'Notify about timer signals while the app is in the background',
    })
    expect(bell).toHaveAttribute('aria-pressed', 'false')
    vi.stubGlobal('Notification', { permission: 'granted' })
    await events.click(bell)
    expect(bell).toHaveAttribute('aria-pressed', 'true')

    setVisibility('hidden')
    await wait(91_000)

    await waitFor(() =>
      expect(showNotification).toHaveBeenCalledWith(
        'Rest is over',
        expect.objectContaining({ body: 'Time for the next set' }),
      ),
    )

    // A timed set signals each of its moments too: the start, the switch, the end.
    setVisibility('visible')
    await events.click(screen.getByRole('button', { name: 'Start set 1' }))
    setVisibility('hidden')
    // One wait per stretch: each next stretch starts once the page shows it.
    await wait(PREPARE_SECONDS * 1000 + 250)
    await wait(30_500)
    await wait(SWITCH_SECONDS * 1000)
    await wait(30_500)
    await waitFor(() =>
      expect(
        showNotification.mock.calls.map(([title, options]) => [
          title,
          options.body,
        ]),
      ).toEqual([
        ['Rest is over', 'Time for the next set'],
        ['Plank, side 1', '0:30'],
        ['Switch sides', '0:05'],
        ['Plank, side 2', '0:30'],
        ['Plank: done', 'Rest 1:30'],
      ]),
    )
  })
})
