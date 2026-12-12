import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  browserTimeZone,
  dismissedTimeZone,
  dismissTimeZone,
  timeZoneChoices,
  timeZoneLabel,
} from './timeZones'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('time zones', () => {
  it('reads the device zone from the browser', () => {
    expect(browserTimeZone()).toBe(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    )
  })

  it('treats a missing or failing answer as unknown', () => {
    const real = Intl.DateTimeFormat().resolvedOptions()
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      ...real,
      timeZone: '',
    })
    expect(browserTimeZone()).toBeUndefined()

    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new RangeError('no Intl')
    })
    expect(browserTimeZone()).toBeUndefined()
  })

  it('offers the browser list plus UTC and the current zones, sorted', () => {
    const zones = timeZoneChoices('Asia/Calcutta', null, undefined)
    expect(zones).toContain('Asia/Karachi')
    expect(zones).toContain('UTC')
    expect(zones).toContain('Asia/Calcutta')
    expect(new Set(zones).size).toBe(zones.length)
    expect([...zones].sort((a, b) => a.localeCompare(b))).toEqual(zones)
  })

  it('labels a zone with its offset at the given moment', () => {
    const winter = new Date('2026-01-15T12:00:00Z')
    const summer = new Date('2026-07-15T12:00:00Z')
    expect(timeZoneLabel('en', 'Asia/Karachi', winter)).toBe(
      'Asia/Karachi (GMT+05:00)',
    )
    expect(timeZoneLabel('en', 'America/New_York', winter)).toBe(
      'America/New York (GMT-05:00)',
    )
    expect(timeZoneLabel('en', 'America/New_York', summer)).toBe(
      'America/New York (GMT-04:00)',
    )
  })

  it('shows an unknown zone as it is', () => {
    expect(timeZoneLabel('en', 'Nowhere/Gone')).toBe('Nowhere/Gone')
  })

  it('remembers the dismissed device zone', () => {
    expect(dismissedTimeZone(localStorage)).toBeNull()
    dismissTimeZone(localStorage, 'Asia/Tokyo')
    expect(dismissedTimeZone(localStorage)).toBe('Asia/Tokyo')
    expect(dismissedTimeZone(undefined)).toBeNull()
  })
})
