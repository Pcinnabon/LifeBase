import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoUser, fakeApi, json, type ApiCall } from '@/test/fakeApi'
import { renderRoute } from '@/test/render'
import { TIMEZONE_PROMPT_STORAGE_KEY } from './timeZones'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** Pretends the device is in this zone. */
function deviceIn(zone: string) {
  const real = Intl.DateTimeFormat().resolvedOptions()
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
    ...real,
    timeZone: zone,
  })
}

function zoneChanges(calls: ApiCall[]): unknown[] {
  return calls
    .filter(
      (call) => call.method === 'PATCH' && call.path === '/api/v1/auth/me',
    )
    .map((call) => call.body)
}

async function openHome(timezone: string | null) {
  const calls = fakeApi(demoUser({ timezone, enabled_sections: [] }))
  renderRoute('/')
  await screen.findByRole('heading', { level: 1 })
  return calls
}

const banner = () => screen.queryByRole('region', { name: 'Time zone change' })

describe('TimeZonePrompt', () => {
  it('fills an empty profile with the device zone without asking', async () => {
    deviceIn('Asia/Karachi')
    const calls = await openHome(null)

    await waitFor(() => {
      expect(zoneChanges(calls)).toEqual([{ timezone: 'Asia/Karachi' }])
    })
    expect(banner()).not.toBeInTheDocument()
  })

  it('stays away when the device and the profile agree', async () => {
    deviceIn('Asia/Karachi')
    const calls = await openHome('Asia/Karachi')

    expect(banner()).not.toBeInTheDocument()
    expect(zoneChanges(calls)).toEqual([])
  })

  it('asks before switching to another device zone', async () => {
    deviceIn('Asia/Tokyo')
    const events = userEvent.setup()
    const calls = await openHome('Asia/Karachi')

    expect(
      await screen.findByText(/another time zone: Asia\/Tokyo/),
    ).toHaveTextContent('dated by the profile’s time zone, Asia/Karachi')
    expect(zoneChanges(calls)).toEqual([])

    await events.click(
      screen.getByRole('button', { name: 'Switch to this time zone' }),
    )

    await waitFor(() => {
      expect(banner()).not.toBeInTheDocument()
    })
    expect(zoneChanges(calls)).toEqual([{ timezone: 'Asia/Tokyo' }])
  })

  it('remembers "Not now" for that device zone only', async () => {
    deviceIn('Asia/Tokyo')
    const events = userEvent.setup()
    const calls = await openHome('Asia/Karachi')

    await events.click(await screen.findByRole('button', { name: 'Not now' }))

    expect(banner()).not.toBeInTheDocument()
    expect(localStorage.getItem(TIMEZONE_PROMPT_STORAGE_KEY)).toBe('Asia/Tokyo')
    expect(zoneChanges(calls)).toEqual([])
  })

  it('asks again when the device moves to yet another zone', async () => {
    localStorage.setItem(TIMEZONE_PROMPT_STORAGE_KEY, 'Asia/Tokyo')
    deviceIn('Europe/Berlin')
    await openHome('Asia/Karachi')

    expect(
      await screen.findByText(/another time zone: Europe\/Berlin/),
    ).toBeInTheDocument()
  })

  it('shows why a switch failed', async () => {
    deviceIn('Asia/Tokyo')
    const events = userEvent.setup()
    await openHome('Asia/Karachi')
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () =>
        json(500, { error: { code: 'internal_error' } }),
      ),
    )

    await events.click(
      await screen.findByRole('button', { name: 'Switch to this time zone' }),
    )

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(banner()).toBeInTheDocument()
  })
})
