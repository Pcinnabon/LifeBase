// Runs the showcase's screenshot tests in Linux, in Playwright's Docker image of the
// version in package-lock.json, the same image CI uses (fonts are drawn differently on
// Windows, so references made there would never match CI).
//
//   npm run showcase:update   makes new reference pictures for what changed and copies
//                             them to e2e-showcase/__screenshots__/ (review, then commit)
//   npm run showcase:docker   only checks, as CI does
//
// Needs Docker Desktop running. The repository is mounted read-only and copied inside
// the container, so the Windows node_modules is never touched.

import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const playwright: unknown = JSON.parse(
  readFileSync(
    new URL('../node_modules/@playwright/test/package.json', import.meta.url),
    'utf8',
  ),
)
if (
  typeof playwright !== 'object' ||
  playwright === null ||
  !('version' in playwright) ||
  typeof playwright.version !== 'string'
) {
  throw new Error('@playwright/test is not installed: run npm ci first')
}
const version = playwright.version
const image = `mcr.microsoft.com/playwright:v${version}-noble`
const update = process.argv.includes('--update')

const repo = fileURLToPath(new URL('../../', import.meta.url))
const screenshots = fileURLToPath(
  new URL('../e2e-showcase/__screenshots__/', import.meta.url),
)

const steps = [
  'set -e',
  'mkdir -p /work/web',
  // Everything of web/ except what is built or installed on Windows.
  'cd /repo/web && tar --exclude=./node_modules --exclude=./dist --exclude=./dist-showcase --exclude=./coverage --exclude=./test-results --exclude=./playwright-report -cf - . | tar -xf - -C /work/web',
  // The colours page reads design/tokens.json.
  'cp -r /repo/design /work/design',
  'cd /work/web',
  'npm ci --no-audit --no-fund --loglevel=error',
  'npm run showcase:build',
  `npx playwright test --config playwright.showcase.config.ts${update ? ' --update-snapshots=changed' : ''}`,
  ...(update ? ['cp -r e2e-showcase/__screenshots__/. /screenshots/'] : []),
]

console.log(`${update ? 'Updating' : 'Checking'} screenshots in ${image}`)
const result = spawnSync(
  'docker',
  [
    'run',
    '--rm',
    '--ipc=host',
    '-v',
    `${repo}:/repo:ro`,
    '-v',
    `${screenshots}:/screenshots`,
    image,
    'bash',
    '-c',
    steps.join(' && '),
  ],
  { stdio: 'inherit' },
)
process.exit(result.status ?? 1)
