import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  browserTimeZone,
  dismissedTimeZone,
  dismissTimeZone,
  timeZoneChoices,
  zoneOffset,
  zoneTime,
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

  it('tells the offset and the time at the given moment', () => {
    const winter = new Date('2026-01-15T12:00:00Z')
    const summer = new Date('2026-07-15T12:00:00Z')
    expect(zoneOffset('Asia/Karachi', winter)).toBe('UTC+5')
    expect(zoneOffset('Asia/Kolkata', winter)).toBe('UTC+5:30')
    expect(zoneOffset('UTC', winter)).toBe('UTC')
    expect(zoneOffset('America/New_York', winter)).toBe('UTC-5')
    expect(zoneOffset('America/New_York', summer)).toBe('UTC-4')
    expect(zoneTime('ru', 'Asia/Karachi', winter)).toBe('17:00')
  })

  it('says nothing about an unknown zone', () => {
    expect(zoneOffset('Nowhere/Gone')).toBe('')
    expect(zoneTime('en', 'Nowhere/Gone')).toBe('')
  })

  it('remembers the dismissed device zone', () => {
    expect(dismissedTimeZone(localStorage)).toBeNull()
    dismissTimeZone(localStorage, 'Asia/Tokyo')
    expect(dismissedTimeZone(localStorage)).toBe('Asia/Tokyo')
    expect(dismissedTimeZone(undefined)).toBeNull()
  })
})
