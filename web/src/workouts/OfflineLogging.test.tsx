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
import { combine, demoProgram, fakePrograms } from '@/test/fakePrograms'
import { demoPractice, demoToday, fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** The day's screen with a fake server whose network can be cut. While `refuse` is
 * set, the server refuses a start with that error code. */
function open(today = [demoToday()]) {
  const network = { down: false, refuse: null as string | null }
  const calls = fakeApi(
    demoUser(),
    combine(
      ({ method, path }) =>
        network.refuse && method === 'POST' && path === '/api/v1/sessions'
          ? json(409, { error: { code: network.refuse } })
          : undefined,
      fakeWorkouts(today),
      fakePrograms([demoProgram()]),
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
  renderRoute('/workouts')
  return { calls, events, network }
}

function setCell(exercise: string, number: number, total: number) {
  return within(
    screen.getByRole('group', { name: `Sets of ${exercise}` }),
  ).getByRole('button', { name: `Set ${number} of ${total}` })
}

async function backOnline(network: { down: boolean }) {
  network.down = false
  await act(async () => {
    reportConnection()
    await Promise.resolve()
  })
}

describe('a workout without a network', () => {
  it('starts, ticks off and finishes on the device, then is sent in order', async () => {
    const { calls, events, network } = open()
    const today = await screen.findByRole('region', { name: 'Today' })
    network.down = true

    await events.click(
      within(today).getByRole('button', { name: 'Start workout' }),
    )

    expect(
      await screen.findByRole('heading', { name: 'Day A · Push-ups' }),
    ).toBeInTheDocument()
    expect(screen.getByText('0 of 5 sets')).toBeInTheDocument()
    expect(
      screen.getByText(/Saved on this device/, { selector: 'p' }),
    ).toBeInTheDocument()
    expect(screen.getByText('1 change will sync later')).toBeInTheDocument()
    for (const [name, number, total] of [
      ['Push-ups', 1, 3],
      ['Push-ups', 2, 3],
      ['Push-ups', 3, 3],
      ['Plank', 1, 2],
    ] as const) {
      await events.click(setCell(name, number, total))
    }
    await waitFor(() =>
      expect(screen.getByText('4 of 5 sets')).toBeInTheDocument(),
    )
    // Changes that wait keep the current version of the app.
    expect(renderHook(() => useAppUpdateHeld()).result.current).toBe(true)

    await events.click(screen.getByRole('button', { name: 'Finish' }))
    const card = await screen.findByRole('region', { name: 'Today' })
    expect(await within(card).findByText('Counted')).toBeInTheDocument()
    expect(screen.getByText('6 changes will sync later')).toBeInTheDocument()
    const offline = calls.length

    await backOnline(network)

    await waitFor(() =>
      expect(screen.queryByText(/will sync later/)).not.toBeInTheDocument(),
    )
    const sent = calls
      .slice(offline)
      .filter(
        (call) =>
          call.method !== 'GET' && call.path.startsWith('/api/v1/sessions'),
      )
      .map((call) => call.method)
    expect(sent).toEqual(['POST', 'PUT', 'PUT', 'PUT', 'PUT', 'PATCH'])
    const start = calls.slice(offline).find((call) => call.method === 'POST')
    expect(start?.body).toMatchObject({
      program_id: '00000000-0000-4000-9000-000000000001',
      made_at: expect.any(String),
    })
    const finish = calls.slice(offline).find((call) => call.method === 'PATCH')
    expect(finish?.body).toMatchObject({ finished: true })
    expect(within(card).getByText('Counted')).toBeInTheDocument()
  })

  it('starts the short version of a practice', async () => {
    const { events, network } = open([demoPractice()])
    const today = await screen.findByRole('region', { name: 'Today' })
    network.down = true

    await events.click(
      within(today).getByRole('button', { name: 'Short version' }),
    )

    expect(
      await screen.findByRole('heading', { name: 'Morning routine' }),
    ).toBeInTheDocument()
    expect(screen.getByText('0 of 1 items')).toBeInTheDocument()
  })

  it('says why the server refused the changes', async () => {
    const { calls, events, network } = open()
    const today = await screen.findByRole('region', { name: 'Today' })
    network.down = true
    await events.click(
      within(today).getByRole('button', { name: 'Start workout' }),
    )
    await screen.findByRole('heading', { name: 'Day A · Push-ups' })
    await events.click(setCell('Push-ups', 1, 3))
    await waitFor(() =>
      expect(screen.getByText('2 changes will sync later')).toBeInTheDocument(),
    )
    network.refuse = 'workout_exists'
    const offline = calls.length

    await backOnline(network)

    // The outbox reports the rejection, and the page finds out that there is no such
    // workout.
    expect(
      await screen.findByText(
        /^The workout marks of \w+ \d+, \d{4} were not saved\. This program already has a workout today\.$/,
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Check' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/workouts\/calendar\?month=\d{4}-\d{2}$/),
    )
    const missing = 'This workout was not found.'
    expect(await screen.findByRole('alert')).toHaveTextContent(missing)
    // The ticks of the refused workout are dropped with it.
    expect(calls.slice(offline).some((call) => call.method === 'PUT')).toBe(
      false,
    )
    expect(screen.queryByText(/will sync later/)).not.toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() =>
      expect(screen.queryByText(/were not saved/)).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('alert')).toHaveTextContent(missing)
  })

  it('discards a workout that never reached the server', async () => {
    const { calls, events, network } = open()
    const today = await screen.findByRole('region', { name: 'Today' })
    network.down = true
    await events.click(
      within(today).getByRole('button', { name: 'Start workout' }),
    )
    await screen.findByRole('heading', { name: 'Day A · Push-ups' })

    await events.click(screen.getByRole('button', { name: 'Discard' }))
    const dialog = await screen.findByRole('alertdialog')
    await events.click(within(dialog).getByRole('button', { name: 'Discard' }))

    const card = await screen.findByRole('region', { name: 'Today' })
    expect(
      within(card).getByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/will sync later/)).not.toBeInTheDocument()
    expect(calls.some((call) => call.method === 'DELETE')).toBe(false)
  })

  it('warns before signing out with changes not sent', async () => {
    const { calls, events, network } = open()
    const today = await screen.findByRole('region', { name: 'Today' })
    network.down = true
    await events.click(
      within(today).getByRole('button', { name: 'Start workout' }),
    )
    await screen.findByRole('heading', { name: 'Day A · Push-ups' })
    await events.click(screen.getByRole('link', { name: '← Workouts' }))
    await events.click(
      await screen.findByRole('link', { name: 'Close section' }),
    )
    // The side menu and the picture in the bar both lead there.
    const [profile] = await screen.findAllByRole('link', { name: 'Profile' })
    await events.click(profile)

    await events.click(await screen.findByRole('button', { name: 'Sign out' }))

    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent(
      '1 workout change has not been sent yet. If you sign out now, it is lost.',
    )
    expect(
      within(dialog).getByRole('button', { name: 'Sign out anyway' }),
    ).toBeVisible()
    await backOnline(network)
    await events.click(
      await within(dialog).findByRole('button', { name: 'Sign out' }),
    )
    await waitFor(() =>
      expect(calls.some((call) => call.path === '/api/v1/auth/logout')).toBe(
        true,
      ),
    )
  })
})
