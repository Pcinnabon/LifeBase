import { afterEach, describe, expect, it, vi } from 'vitest'
import { describeDevice } from './device'

function browserTells(data: unknown) {
  Object.defineProperty(navigator, 'userAgentData', {
    configurable: true,
    value: data,
  })
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'userAgentData')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function screenIs(installed: boolean) {
  vi.stubGlobal('screen', { width: 412, height: 915 })
  vi.stubGlobal('devicePixelRatio', 2.625)
  vi.stubGlobal('innerWidth', 412)
  vi.stubGlobal('innerHeight', 780)
  vi.stubGlobal('matchMedia', () => ({ matches: installed }))
}

describe('describing the device', () => {
  it('names the browser, the system and the model exactly', async () => {
    screenIs(true)
    browserTells({
      getHighEntropyValues: () =>
        Promise.resolve({
          platform: 'Android',
          platformVersion: '16.0.0',
          model: 'Demo Phone',
          fullVersionList: [
            { brand: 'Not_A Brand', version: '99.0.0.0' },
            { brand: 'Chromium', version: '150.0.1.2' },
            { brand: 'Google Chrome', version: '150.0.1.2' },
          ],
        }),
    })
    expect(await describeDevice()).toBe(
      'Google Chrome 150.0.1.2, Android 16.0.0, Demo Phone, screen 412×915 @2.63, window 412×780, installed app',
    )
  })

  it.each([
    ['10.0.0', 'Windows 10'],
    ['19.0.0', 'Windows 11'],
  ])('calls Windows %s by its usual name', async (platformVersion, name) => {
    screenIs(false)
    browserTells({
      getHighEntropyValues: () =>
        Promise.resolve({
          platform: 'Windows',
          platformVersion,
          model: '',
          fullVersionList: [{ brand: 'Chromium', version: '150.0' }],
        }),
    })
    expect(await describeDevice()).toMatch(`Chromium 150.0, ${name}, screen`)
  })

  it('falls back to what every browser tells', async () => {
    screenIs(false)
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Made-up/1.0')
    const expected =
      'Made-up/1.0, screen 412×915 @2.63, window 412×780, browser tab'
    expect(await describeDevice()).toBe(expected)
    browserTells({ getHighEntropyValues: () => Promise.reject(new Error()) })
    expect(await describeDevice()).toBe(expected)
  })

  it('stays within what the server takes', async () => {
    screenIs(false)
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('x'.repeat(900))
    expect(await describeDevice()).toHaveLength(500)
  })
})
