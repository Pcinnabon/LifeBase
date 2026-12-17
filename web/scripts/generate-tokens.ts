// Writes the website's CSS variables and the Compose theme from design/tokens.json.
//   npm run tokens:generate         write both files
//   npm run tokens:check            fail if a committed file differs from the tokens (CI)
// Runs with Node's own TypeScript support, no build step.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderCss } from '../src/design/css.ts'
import { renderKotlin } from '../src/design/kotlin.ts'
import { parseTokens } from '../src/design/tokens.ts'

const root = (path: string) =>
  fileURLToPath(new URL(`../../${path}`, import.meta.url))

const tokens = parseTokens(
  JSON.parse(readFileSync(root('design/tokens.json'), 'utf8')),
)

const outputs: Record<string, string> = {
  'web/src/styles/tokens.css': renderCss(tokens),
  'mobile/designsystem/src/commonMain/kotlin/lifebase/designsystem/Tokens.kt':
    renderKotlin(tokens),
}

const check = process.argv.includes('--check')
let stale = false
for (const [path, content] of Object.entries(outputs)) {
  const file = root(path)
  if (check) {
    let current = ''
    try {
      current = readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
    } catch {
      // A missing file is stale.
    }
    if (current !== content) {
      console.error(`${path} does not match design/tokens.json`)
      stale = true
    }
  } else {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
    console.log(`wrote ${path}`)
  }
}
if (stale) {
  console.error(
    'Run `npm --prefix web run tokens:generate` and commit the result.',
  )
  process.exit(1)
}
