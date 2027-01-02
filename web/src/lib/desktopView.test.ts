import { afterEach, describe, expect, it, vi } from 'vitest'
import { hasForeignDesktopView } from './desktopView'

afterEach(() => {
  vi.unstubAllGlobals()
})

function opened({
  window: width,
  screen = 384,
  scale = width > screen ? screen / width : 1,
  by = 'navigate',
}: {
  window: number
  screen?: number
  scale?: number
  by?: NavigationTimingType | null
}) {
  vi.stubGlobal('innerWidth', width)
  vi.stubGlobal('screen', { width: screen })
  vi.stubGlobal('visualViewport', { scale })
  vi.stubGlobal('performance', {
    getEntriesByType: () => (by ? [{ type: by }] : []),
  })
  return hasForeignDesktopView()
}

describe('the desktop view a phone brings from another site', () => {
  it('is a page wider than the screen', () => {
    expect(opened({ window: 980 })).toBe(true)
    expect(opened({ window: 980, by: 'back_forward' })).toBe(true)
    expect(opened({ window: 980, by: null })).toBe(true)
  })

  it('is not the usual view of a phone', () => {
    expect(opened({ window: 384 })).toBe(false)
  })

  it('stays when it is still there after a reload: the member wants it', () => {
    expect(opened({ window: 980, by: 'reload' })).toBe(false)
  })

  it('is not a page zoomed out on a computer', () => {
    expect(opened({ window: 3840, screen: 1920, scale: 1 })).toBe(false)
  })
})
