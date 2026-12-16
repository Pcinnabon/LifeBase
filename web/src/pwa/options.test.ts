import { describe, expect, it } from 'vitest'
import { NETWORK_ONLY_PATHS, pwaOptions } from './options'

const denied = (path: string) => NETWORK_ONLY_PATHS.some((re) => re.test(path))

describe('PWA options', () => {
  it('never answers API addresses from the service worker', () => {
    expect(pwaOptions.workbox?.navigateFallbackDenylist).toBe(
      NETWORK_ONLY_PATHS,
    )
    expect(denied('/api/v1/auth/google/callback?code=x&state=y')).toBe(true)
    expect(denied('/api/v1/auth/me')).toBe(true)
    expect(denied('/workouts/sessions/1')).toBe(false)
    expect(denied('/invite/token')).toBe(false)
  })

  it('stores no server data', () => {
    expect(pwaOptions.workbox?.runtimeCaching).toBeUndefined()
  })

  it('adds the notification tap handler to the service worker', () => {
    expect(pwaOptions.workbox?.importScripts).toEqual(['/sw-notifications.js'])
  })

  it('asks before switching to a new version', () => {
    expect(pwaOptions.registerType).toBe('prompt')
  })

  it('sets no theme colour in the manifest, so Android bars follow the theme', () => {
    // A key set to undefined keeps vite-plugin-pwa's own default out of the build.
    expect(pwaOptions.manifest).toHaveProperty('theme_color', undefined)
  })

  it('has installable icons, a maskable one among them', () => {
    const icons = pwaOptions.manifest ? pwaOptions.manifest.icons : []
    const sizes = icons?.map((icon) => icon.sizes)
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']))
    expect(icons?.some((icon) => icon.purpose === 'maskable')).toBe(true)
  })
})
