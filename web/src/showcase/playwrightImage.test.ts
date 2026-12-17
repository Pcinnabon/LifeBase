import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// CI compares the showcase's screenshots in Playwright's Docker image; its tag must be
// the Playwright version the references were made with (scripts/showcase-snapshots.ts
// takes the installed one). When Dependabot raises @playwright/test, this fails until
// the image in ci.yml is raised too and the references are made again.

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), 'utf8')

describe('the Playwright image of the showcase CI job', () => {
  it('matches @playwright/test in package-lock.json', () => {
    const version =
      /"node_modules\/@playwright\/test": \{\s*"version": "([^"]+)"/.exec(
        read('../../package-lock.json'),
      )?.[1]
    const ci = read('../../../.github/workflows/ci.yml')
    expect(version).toBeDefined()
    expect(ci).toContain(`mcr.microsoft.com/playwright:v${version}-noble`)
  })
})
