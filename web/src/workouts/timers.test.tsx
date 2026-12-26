import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoUser, fakeApi } from '@/test/fakeApi'
import {
  combine,
  demoDocument,
  demoProgram,
  fakePrograms,
} from '@/test/fakePrograms'
import { demoToday, fakeWorkouts, newSession } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'
import { OVER_MS } from './useWorkoutTimer'
import {
  clockText,
  elapsedShare,
  PREPARE_SECONDS,
  setSteps,
  SIGNAL_VIBRATION_MS,
  SWITCH_SECONDS,
  timerText,
  type ActiveTimer,
} from './timer'

describe('timer helpers', () => {
  it('starts a timed set with a pause and splits one done on each side', () => {
    const prepare = { kind: 'prepare', seconds: PREPARE_SECONDS, side: null }
    expect(setSteps(30, false)).toEqual([
      prepare,
      { kind: 'work', seconds: 30, side: null },
    ])
    expect(setSteps(20, true)).toEqual([
      prepare,
      { kind: 'work', seconds: 20, side: 1 },
      { kind: 'switch', seconds: SWITCH_SECONDS, side: null },
      { kind: 'work', seconds: 20, side: 2 },
    ])
  })

  it('formats and counts time', () => {
    expect(clockText(65)).toBe('01:05')
    expect(clockText(0)).toBe('00:00')
    const rest: ActiveTimer = {
      kind: 'rest',
      seconds: 10,
      endsAt: 20_000,
      paused: null,
    }
    expect(timerText(rest, 14_500)).toBe('00:06')
    expect(timerText(rest, 30_000)).toBe('00:00')
    expect(elapsedShare(rest, 15_000)).toBe(0.5)
    // A paused timer keeps what is left, whatever the clock says.
    expect(timerText({ ...rest, paused: 3000 }, 90_000)).toBe('00:03')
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
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vibrate.mockClear()
  })

  /** The main part of a workout whose plank is done on each side and has a rest. */
  async function openWorkout() {
    const document = demoDocument()
    const plank = document.workouts[0].variants[0].stages[1].exercises[1]
    plank.per_side = true
    plank.rest_seconds = 60
    const item = demoToday({}, document)
    const calls = fakeApi(
      demoUser(),
      combine(
        fakeWorkouts([{ ...item, session: newSession('s-1', item) }]),
        fakePrograms([demoProgram({ id: item.program_id, document })]),
      ),
    )
    const events = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    })
    renderRoute('/workouts/sessions/s-1')
    await events.click(
      await screen.findByRole('button', { name: /^Main part/ }),
    )
    return { calls, events }
  }

  const wait = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms)
    })
  /** Only `wait` moves the time: a slow computer cannot outlast the 2 seconds that the
   * end of a timer is shown. */
  const holdTime = () => vi.setTimerTickMode('manual')
  /** The time goes on: a click needs it. */
  const letTimeGo = () => vi.setTimerTickMode('interval')
  const push = (set: number) =>
    screen.getByRole('button', { name: `Mark Push-ups, set ${set}` })
  /** The first of the two plank sets that has a timer. */
  const startPlank = () =>
    screen.getAllByRole('button', {
      name: 'Start the timer, 00:30: Plank',
    })[0]

  function setVisibility(state: DocumentVisibilityState) {
    Object.defineProperty(document, 'visibilityState', {
      value: state,
      configurable: true,
    })
    document.dispatchEvent(new Event('visibilitychange'))
  }

  it('starts a rest after a set, pauses it, adds time and signals the end', async () => {
    const { events } = await openWorkout()
    await events.click(push(1))
    const timer = within(screen.getByRole('timer', { name: 'Rest' }))
    expect(timer.getByText('01:30')).toBeInTheDocument()

    await events.click(timer.getByRole('button', { name: 'Pause' }))
    await wait(20_000)
    expect(timer.getByText('01:30')).toBeInTheDocument()
    expect(timer.getByText('Paused')).toBeInTheDocument()
    await events.click(timer.getByRole('button', { name: '+ 30 s' }))
    await events.click(timer.getByRole('button', { name: 'Resume' }))
    expect(timer.getByText('02:00')).toBeInTheDocument()
    await wait(60_000)
    expect(timer.getByText('01:00')).toBeInTheDocument()
    await wait(61_000)

    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    // It ended in view: nothing to add to the signal.
    expect(screen.queryByText(/Rest is over/)).not.toBeInTheDocument()
    expect(vibrate).toHaveBeenCalledTimes(1)
    // Over a second, or Android drops it with touch vibration turned off.
    expect(vibrate).toHaveBeenCalledWith(SIGNAL_VIBRATION_MS)
    expect(SIGNAL_VIBRATION_MS).toBeGreaterThan(1000)
  })

  it('takes the whole screen for a timed set, ticks it off and rests in the bar', async () => {
    const { calls, events } = await openWorkout()
    await events.click(startPlank())
    const big = within(await screen.findByRole('dialog', { name: 'Plank' }))
    expect(big.getByRole('timer', { name: 'Get ready' })).toHaveTextContent(
      '00:05',
    )
    expect(vibrate).not.toHaveBeenCalled()
    await events.click(big.getByRole('button', { name: 'Start now' }))
    expect(
      big.getByRole('timer', { name: 'Left side · 1 / 2' }),
    ).toHaveTextContent('00:30')
    expect(big.getByText('The right side comes next.')).toBeInTheDocument()
    await wait(30_500)
    expect(big.getByRole('timer', { name: 'Switch sides' })).toBeInTheDocument()
    await wait(SWITCH_SECONDS * 1000)
    expect(
      big.getByRole('timer', { name: 'Right side · 2 / 2' }),
    ).toBeInTheDocument()
    holdTime()
    await wait(30_000)

    // The end stays in sight for a moment, then the sets are back.
    expect(big.getByRole('timer', { name: 'Time is up' })).toHaveTextContent(
      '00:00',
    )
    await wait(OVER_MS)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    letTimeGo()
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Mark Plank, set 1' }),
      ).toHaveAttribute('aria-pressed', 'true'),
    )
    expect(calls.find(({ method }) => method === 'PUT')?.body).toEqual({
      sets: [{ stage: 1, exercise: 1, set: 0, done: true }],
    })
    // The rest goes on in the bar and opens to the whole screen again.
    const bar = within(screen.getByRole('timer', { name: 'Rest' }))
    await events.click(bar.getByRole('button', { name: 'Expand the timer' }))
    const again = within(await screen.findByRole('dialog', { name: 'Rest' }))
    await events.click(again.getByRole('button', { name: 'Stop' }))
    await waitFor(() =>
      expect(screen.queryByRole('timer')).not.toBeInTheDocument(),
    )
    // The next rest starts in the bar again.
    await events.click(push(1))
    expect(screen.getByRole('timer', { name: 'Rest' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('leaves the whole screen after a rest, by itself or at once', async () => {
    const { events } = await openWorkout()
    const restOver = async (set: number) => {
      await events.click(push(set))
      await events.click(
        screen.getByRole('button', { name: 'Expand the timer' }),
      )
      holdTime()
      await wait(90_500)
      return within(screen.getByRole('dialog', { name: 'Rest is over' }))
    }
    const first = await restOver(1)
    expect(first.getByText('Time for the next set')).toBeInTheDocument()
    await wait(OVER_MS)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    letTimeGo()
    const second = await restOver(2)
    letTimeGo()
    await events.click(second.getByRole('button', { name: 'Back to sets' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('tells how long ago a rest ended while the page was away', async () => {
    const { events } = await openWorkout()
    await events.click(push(1))
    setVisibility('hidden')
    await wait(90_500)
    expect(vibrate).toHaveBeenCalledTimes(1)
    await wait(42_000)
    setVisibility('visible')
    // The note is already there; wait for the return to refresh its time.
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        /^Rest is over · 4[23] seconds ago$/,
      ),
    )
    await events.click(screen.getByRole('button', { name: 'Back to sets' }))
    expect(screen.queryByText(/Rest is over/)).not.toBeInTheDocument()
  })

  it('notices a rest that ended while the page was frozen', async () => {
    const { events } = await openWorkout()
    await events.click(push(1))
    // A frozen page runs no timers: the clock jumps on without them.
    vi.setSystemTime(Date.now() + 200_000)
    await wait(250)
    expect(screen.getByRole('status')).toHaveTextContent(
      'Rest is over · 1 minute ago',
    )
    // The next timer replaces the note.
    await events.click(push(2))
    expect(screen.queryByText(/Rest is over/)).not.toBeInTheDocument()
    expect(screen.getByRole('timer', { name: 'Rest' })).toBeInTheDocument()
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
    const { events } = await openWorkout()
    await events.click(startPlank())
    const big = within(await screen.findByRole('dialog', { name: 'Plank' }))
    expect(
      big.getByText(
        'Notifications are off. The signal plays only while the timer is open.',
      ),
    ).toBeInTheDocument()
    const [bell] = big.getAllByRole('button', { name: 'Turn on notifications' })
    vi.stubGlobal('Notification', { permission: 'granted' })
    await events.click(bell)
    expect(
      await big.findByRole('button', { name: 'Turn off notifications' }),
    ).toBeInTheDocument()

    setVisibility('hidden')
    // One wait per stretch: each next stretch starts once the page shows it.
    await wait(PREPARE_SECONDS * 1000 + 250)
    await wait(30_500)
    await wait(SWITCH_SECONDS * 1000)
    await wait(30_500)
    await wait(60_500)
    await waitFor(() =>
      expect(
        showNotification.mock.calls.map(([title, options]) => [
          title,
          options.body,
        ]),
      ).toEqual([
        ['Plank: Left side · 1 / 2', '00:30'],
        ['Plank: Switch sides', '00:05'],
        ['Plank: Right side · 2 / 2', '00:30'],
        ['Plank: done', 'Rest 01:00'],
        ['Rest is over', 'Time for the next set'],
      ]),
    )
  })
})
