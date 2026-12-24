import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Toaster } from '@/components/Toaster'
import { deviceOf, resetInstall } from '@/pwa/install'
import { InstallRow } from './InstallRow'

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1'
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15'
const ANDROID =
  'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/147.0.0.0 Mobile Safari/537.36'
const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/147.0.0.0 Safari/537.36'

afterEach(() => {
  act(resetInstall)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const row = () => screen.queryByRole('button', { name: 'Install the app' })

async function openRow(userAgent = WINDOWS) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
  const events = userEvent.setup()
  render(<InstallRow />)
  await events.click(screen.getByRole('button', { name: 'Install the app' }))
  return events
}

/** The browser says that it can show its own window. */
function announce(prompt: () => Promise<unknown>) {
  const event = Object.assign(
    new Event('beforeinstallprompt', { cancelable: true }),
    { prompt },
  )
  act(() => void window.dispatchEvent(event))
  return event
}

describe('installing the app', () => {
  it('opens the window of the browser, and the guide once it is used up', async () => {
    const prompt = vi.fn(() => Promise.resolve({ outcome: 'dismissed' }))
    const event = announce(prompt)
    expect(event.defaultPrevented).toBe(true)
    const events = await openRow()
    expect(prompt).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog')).toBeNull()

    await events.click(screen.getByRole('button', { name: 'Install the app' }))
    expect(await screen.findByRole('dialog')).toBeVisible()
    expect(prompt).toHaveBeenCalledOnce()
  })

  it('shows the guide when the browser refuses to open its window', async () => {
    announce(() => Promise.reject(new Error('refused')))
    await openRow()
    expect(await screen.findByRole('dialog')).toBeVisible()
  })

  it.each([
    [
      'an iPhone',
      IPHONE,
      ['Tap Share', 'Choose Add to Home Screen', 'Tap Add'],
    ],
    [
      'Android',
      ANDROID,
      ['Open the browser menu', 'Choose Install app', 'Confirm'],
    ],
    [
      'a computer',
      WINDOWS,
      ['Chrome, Edge', 'Safari on a Mac', 'Firefox on Windows'],
    ],
  ])('explains the way on %s', async (_, userAgent, steps) => {
    const events = await openRow(userAgent)
    await screen.findByRole('dialog', { name: 'Install the app' })
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent),
    ).toEqual(steps)
    await events.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('says that the app is installed and takes the row away', () => {
    render(
      <>
        <InstallRow />
        <Toaster />
      </>,
    )
    expect(row()).toBeVisible()
    act(() => void window.dispatchEvent(new Event('appinstalled')))
    expect(row()).toBeNull()
    expect(screen.getByText('LifeBase is installed')).toBeVisible()
  })

  it('has no row inside the installed app', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(display-mode: standalone)',
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    render(<InstallRow />)
    expect(row()).toBeNull()
  })
})

describe('the device', () => {
  it.each([
    [IPHONE, 5, 'ios'],
    // An iPad calls itself a Mac.
    [MAC, 5, 'ios'],
    [MAC, 0, 'computer'],
    [ANDROID, 5, 'android'],
    [WINDOWS, 10, 'computer'],
  ])('is told by %s with %i touch points', (userAgent, maxTouchPoints, is) => {
    expect(deviceOf({ userAgent, maxTouchPoints })).toBe(is)
  })
})
