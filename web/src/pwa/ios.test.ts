import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pwaOptions } from './options'

// What iOS needs to install the website as an app, checked without an iPhone. Safari
// reads the home screen icon from index.html, not from the manifest.

// Vitest runs from web/ (npm --prefix web test); import.meta.url is not a file URL in jsdom.
const webRoot = process.cwd()
const page = new DOMParser().parseFromString(
  readFileSync(join(webRoot, 'index.html'), 'utf8'),
  'text/html',
)

/** Width, height and colour type of a PNG file, from its header (IHDR). */
function pngHeader(bytes: Buffer) {
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    colorType: bytes[25],
  }
}

describe('iOS home screen app', () => {
  it('has a 180x180 apple-touch-icon without transparency', () => {
    const href = page
      .querySelector('link[rel="apple-touch-icon"]')
      ?.getAttribute('href')
    expect(href).toBe('/apple-touch-icon-180x180.png')
    const icon = pngHeader(readFileSync(join(webRoot, `public${href}`)))
    // iOS fills transparent pixels with black: colour type 2 is RGB with no alpha.
    expect(icon).toEqual({ width: 180, height: 180, colorType: 2 })
    expect(pwaOptions.includeAssets).toContain('apple-touch-icon-180x180.png')
  })

  it('colours the status bar for light and dark themes', () => {
    const media = [...page.querySelectorAll('meta[name="theme-color"]')].map(
      (meta) => meta.getAttribute('media'),
    )
    expect(media).toEqual([
      '(prefers-color-scheme: light)',
      '(prefers-color-scheme: dark)',
    ])
  })

  it('lets the page use the safe-area insets', () => {
    const viewport = page
      .querySelector('meta[name="viewport"]')
      ?.getAttribute('content')
    expect(viewport).toContain('viewport-fit=cover')
  })

  it('opens full screen from the home screen at the start page', () => {
    const manifest = pwaOptions.manifest
    expect(manifest && manifest.display).toBe('standalone')
    expect(manifest && manifest.start_url).toBe('/')
    expect(manifest && manifest.scope).toBe('/')
  })
})
