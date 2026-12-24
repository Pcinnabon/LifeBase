import {
  act,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { reportConnection } from '@/api/connection'
import { useAppUpdateHeld } from '@/pwa/hold'
import { demoUser, fakeApi, json } from '@/test/fakeApi'
import { fakeCalendar } from '@/test/fakeCalendar'
import { combine, demoProgram, fakePrograms } from '@/test/fakePrograms'
import { demoRoutineToday, demoToday, fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** The day's page with a fake server whose network can be cut. While `refuse` is set,
 * the server refuses a start with that error code. */
async function openWithoutNetwork(today = [demoToday()]) {
  const network = { down: false, refuse: null as string | null }
  const calls = fakeApi(
    demoUser(),
    combine(
      ({ method, path }) =>
        network.refuse && method === 'POST' && path === '/api/v1/sessions'
          ? json(409, { error: { code: network.refuse } })
          : undefined,
      fakeWorkouts(today),
      fakePrograms(today.map(({ program_id: id }) => demoProgram({ id }))),
      fakeCalendar([]),
    ),
  )
  const fakeFetch = vi.mocked(fetch)
  const server = fakeFetch.getMockImplementation()
  fakeFetch.mockImplementation((input, init) => {
    if (network.down) return Promise.reject(new TypeError('Failed to fetch'))
    if (!server) throw new Error('no fake server')
    return server(input, init)
  })
  const events = userEvent.setup()
  const { router } = renderRoute('/workouts')
  const start = await screen.findByRole('button', { name: 'Start' })
  network.down = true
  await events.click(start)
  return { calls, events, network, router }
}

const mark = (name: string) => screen.findByRole('button', { name })
const mainPart = () => screen.findByRole('button', { name: /^Main part/ })

async function backOnline(network: { down: boolean }) {
  network.down = false
  await act(async () => {
    reportConnection()
    await Promise.resolve()
  })
}

describe('a workout without a network', () => {
  it('starts, ticks off and finishes on the device, then is sent in order', async () => {
    const { calls, events, network } = await openWithoutNetwork()
    expect(await screen.findByText('0 / 5')).toBeInTheDocument()
    expect(screen.getByText('You’re offline')).toBeInTheDocument()
    expect(screen.getByText('1 change will sync later')).toBeInTheDocument()
    await events.click(await mainPart())
    for (const name of [
      'Mark Push-ups, set 1',
      'Mark Push-ups, set 2',
      'Mark Push-ups, set 3',
      'Mark Plank, set 1',
    ]) {
      await events.click(await mark(name))
    }
    expect(await screen.findByText('4 / 5')).toBeInTheDocument()
    // Changes that wait keep the current version of the app.
    expect(renderHook(() => useAppUpdateHeld()).result.current).toBe(true)

    await events.click(screen.getByRole('button', { name: 'Finish' }))
    expect(
      await screen.findByRole('heading', { name: 'Counted' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/It is saved on this device and will be sent later\./),
    ).toBeInTheDocument()
    const offline = calls.length

    await backOnline(network)

    await waitFor(() =>
      expect(
        calls
          .slice(offline)
          .filter(
            ({ method, path }) =>
              method !== 'GET' && path.startsWith('/api/v1/sessions'),
          )
          .map(({ method }) => method),
      ).toEqual(['POST', 'PUT', 'PUT', 'PUT', 'PUT', 'PATCH']),
    )
    const sent = calls.slice(offline)
    expect(sent.find(({ method }) => method === 'POST')?.body).toMatchObject({
      program_id: '00000000-0000-4000-9000-000000000001',
      workout_index: 0,
      variant_index: 0,
      made_at: expect.any(String),
    })
    expect(sent.find(({ method }) => method === 'PATCH')?.body).toMatchObject({
      finished: true,
    })
    // Now the server says what comes next.
    expect(await screen.findByText(/Next: /)).toBeInTheDocument()
    expect(screen.queryByText(/will be sent later/)).not.toBeInTheDocument()
  })

  it('does not offer the other version, which the server plans', async () => {
    await openWithoutNetwork([demoRoutineToday()])
    expect(await screen.findByText('0 / 3')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /^Short/, pressed: false }),
    ).not.toBeInTheDocument()
  })

  it('says why the server refused the changes', async () => {
    const { calls, events, network } = await openWithoutNetwork()
    await events.click(await mark('Mark Arm circles'))
    network.refuse = 'workout_exists'
    const offline = calls.length

    await backOnline(network)

    // The page finds out that there is no such workout.
    expect(
      await screen.findByText('This workout was not found.'),
    ).toBeInTheDocument()
    // The ticks of the refused workout are dropped with it.
    expect(calls.slice(offline).some(({ method }) => method === 'PUT')).toBe(
      false,
    )
    expect(
      await screen.findByText(
        /^The workout marks of \w+ \d+, \d{4} were not saved\. This program already has a workout today\.$/,
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Check' })).toHaveAttribute(
      'href',
      expect.stringMatching(
        /^\/workouts\/calendar\?month=\d{4}-\d{2}&day=\d{4}-\d{2}-\d{2}$/,
      ),
    )
    await events.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() =>
      expect(screen.queryByText(/were not saved/)).not.toBeInTheDocument(),
    )
  })

  it('deletes a workout that never reached the server', async () => {
    const { calls, events, router } = await openWithoutNetwork()
    await events.click(await mainPart())
    await events.click(screen.getByRole('button', { name: 'Finish' }))
    await events.click(
      await screen.findByRole('button', { name: 'Finish now' }),
    )
    await events.click(
      await screen.findByRole('button', { name: 'Delete record' }),
    )
    const dialog = within(await screen.findByRole('alertdialog'))
    await events.click(dialog.getByRole('button', { name: 'Delete' }))

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/workouts'),
    )
    expect(
      await screen.findByRole('button', { name: 'Start' }),
    ).toBeInTheDocument()
    expect(calls.some(({ method }) => method === 'DELETE')).toBe(false)
  })

  it('warns before signing out with changes not sent', async () => {
    const { calls, events, network, router } = await openWithoutNetwork()
    await screen.findByText('0 / 5')
    await act(() => router.navigate('/profile'))
    await events.click(await screen.findByRole('button', { name: 'Sign out' }))

    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent(
      'Unsynced changes will be lost. Stay signed in until sync finishes',
    )
    expect(
      within(dialog).getByRole('button', { name: 'Stay signed in' }),
    ).toBeVisible()
    await backOnline(network)
    await events.click(
      await within(dialog).findByRole('button', { name: 'Sign out' }),
    )
    await waitFor(() =>
      expect(calls.some(({ path }) => path === '/api/v1/auth/logout')).toBe(
        true,
      ),
    )
  })
})
