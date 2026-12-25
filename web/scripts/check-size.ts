// Size budget of the built website (run after `npm run build`; CI runs it in the web job).
// The website must stay light on a phone in a gym: what the first page downloads is
// measured gzip-compressed, as the server sends it; fonts are already compressed.
// When a change needs more, raise the budget in the same PR and say why.

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const KB = 1024

/** Budgets in KiB. */
const BUDGET = {
  // Scripts the first page loads (the entry script and its preloaded chunks).
  initialJs: 295,
  // Stylesheets the first page loads. Raised from 20 in step 11.3: the new frame and the
  // drawings arrive while the old pages keep their classes until steps 11.4 and 11.5.
  initialCss: 24,
  // Every script of the build, also pages loaded on demand (charts, editor). Raised from
  // 440 for the section Expenses: its pages and the QR decoder load only when opened.
  // Raised again for this branch, which also has the invitations of 0.12 and the reminders.
  allJs: 510,
  // Font files stored on the device by the service worker (Latin and Cyrillic).
  precachedFonts: 155,
}

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const gz = (file: string) =>
  gzipSync(readFileSync(join(dist, file)), { level: 9 }).length

const html = readFileSync(join(dist, 'index.html'), 'utf8')
const linked = (pattern: RegExp) =>
  [...html.matchAll(pattern)].map((m) => m[1].replace(/^\//, ''))
const initialJs = linked(
  /<(?:script[^>]+src|link[^>]+rel="modulepreload"[^>]+href)="([^"]+\.js)"/g,
)
const initialCss = linked(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+\.css)"/g)

const assets = readdirSync(join(dist, 'assets')).map((f) => `assets/${f}`)
const precachedFonts = assets.filter(
  (f) =>
    f.endsWith('.woff2') && !/-(vietnamese|latin-ext|cyrillic-ext)-/.test(f),
)

const measured: Record<string, number> = {
  initialJs: initialJs.reduce((sum, f) => sum + gz(f), 0),
  initialCss: initialCss.reduce((sum, f) => sum + gz(f), 0),
  allJs: assets
    .filter((f) => f.endsWith('.js'))
    .reduce((sum, f) => sum + gz(f), 0),
  precachedFonts: precachedFonts.reduce(
    (sum, f) => sum + readFileSync(join(dist, f)).length,
    0,
  ),
}

if (initialJs.length === 0 || initialCss.length === 0) {
  console.error(
    'No scripts or stylesheets found in dist/index.html: was the website built?',
  )
  process.exit(1)
}

let over = false
for (const [name, budget] of Object.entries(BUDGET)) {
  const size = measured[name] / KB
  const ok = size <= budget
  over ||= !ok
  console.log(
    `${ok ? 'ok  ' : 'OVER'} ${name}: ${size.toFixed(1)} KiB of ${budget} KiB`,
  )
}
if (over) {
  console.error(
    'The build is over its size budget (web/scripts/check-size.ts).',
  )
  process.exit(1)
}
