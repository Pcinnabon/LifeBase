import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// When upgrading @playwright/test, update the shared image tag and digest in
// ci.yml and review the screenshot references made by showcase-snapshots.ts.

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), 'utf8')

describe('the Playwright image for WebKit and showcase CI', () => {
  it('pins the image matching @playwright/test in package-lock.json', () => {
    const version =
      /"node_modules\/@playwright\/test": \{\s*"version": "([^"]+)"/.exec(
        read('../../package-lock.json'),
      )?.[1]
    const ci = read('../../../.github/workflows/ci.yml')
    expect(version).toBeDefined()
    const image = ci.match(
      /image: &playwright-image (\S+)@sha256:[a-f0-9]{64}$/m,
    )
    expect(image?.[1]).toBe(`mcr.microsoft.com/playwright:v${version}-noble`)
    expect(ci).toContain('image: *playwright-image')
  })
})
