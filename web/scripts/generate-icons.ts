// Run with npm run icons:generate. CI compares every output with the committed file.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
import { JSDOM } from 'jsdom'
import { PNG } from 'pngjs'
import { format } from 'prettier'

const root = new URL('../../', import.meta.url)
const check = process.argv.includes('--check')
function emit(path: string, data: string | Buffer) {
  const file = new URL(path, root)
  if (check) {
    const actual = readFileSync(file)
    assert(
      typeof data === 'string'
        ? actual.toString().replaceAll('\r\n', '\n') === data
        : actual.equals(data),
      path + ' is stale. Run npm run icons:generate.',
    )
  } else {
    mkdirSync(new URL('.', file), { recursive: true })
    writeFileSync(file, data)
  }
}

const doc = new JSDOM(readFileSync(new URL('design/logo.svg', root), 'utf8'), {
  contentType: 'image/svg+xml',
}).window.document
function master(id: string) {
  const group = doc.getElementById(id)
  assert(group)
  function attr(selector: string, key: string) {
    const value = group?.querySelector(selector)?.getAttribute(key)
    assert(value)
    return value
  }
  return {
    svg: group.innerHTML,
    geometry: {
      outline: attr('path', 'd'),
      width: attr('path', 'stroke-width'),
      transform: attr('g', 'transform'),
      letters: attr('g[transform] path', 'd'),
      weight: attr('g[transform] path', 'stroke-width'),
      lime: attr('path', 'stroke'),
      ink: attr('g[transform] path', 'stroke'),
    },
  }
}
const regular = master('regular')
const small = master('small')
const dark = { lime: '#A1E645', ink: '#F4F4F6' }
emit(
  'web/src/assets/logo.json',
  await format(
    JSON.stringify({ regular: regular.geometry, small: small.geometry, dark }),
    { parser: 'json' },
  ),
)

function svg(size: number, body: string, grid = 24) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${grid} ${grid}">${body}</svg>\n`
}
const web = 'web/public/'
const mobile = 'mobile/icons/'
// A favicon has its own viewport and follows the browser theme.
emit(
  web + 'favicon.svg',
  svg(
    32,
    `<style>
.small{display:none}
@media(max-width:24px){.regular{display:none}.small{display:inline}}
@media(prefers-color-scheme:dark){path{stroke:${dark.lime}}g g path{stroke:${dark.ink}}}
</style><g class="regular">${regular.svg}</g><g class="small">${small.svg}</g>`,
  ),
)
for (const size of [16, 32]) {
  emit(
    web + 'favicon-' + size + '.png',
    new Resvg(svg(size, size === 16 ? small.svg : regular.svg))
      .render()
      .asPng(),
  )
}

// Check every visible pixel of the mark before adding the opaque background.
function safeMark(source: string, radius: number) {
  const { pixels, width, height } = new Resvg(source).render()
  assert.equal(width, height)
  for (let i = 0; i < width * height; i++) {
    if (pixels[4 * i + 3] === 0) continue
    const x = (i % width) + 0.5 - width / 2
    const y = Math.floor(i / width) + 0.5 - height / 2
    assert(
      x * x + y * y <= (width * radius) ** 2,
      'Mark exceeds the safe circle',
    )
  }
}

for (const [file, size] of [
  [web + 'apple-touch-icon-180x180.png', 180],
  [web + 'pwa-192x192.png', 192],
  [web + 'pwa-512x512.png', 512],
  [web + 'maskable-512x512.png', 512],
  [mobile + 'ios/AppIcon.png', 1024],
] as const) {
  // The approved tile is 64 units wide with a centred 44-unit mark.
  const mark = `<g transform="translate(10 10) scale(${44 / 24})">${regular.svg}</g>`
  safeMark(svg(size, mark, 64), 0.4)
  const image = new Resvg(svg(size, mark, 64), {
    background: '#FFFFFF',
  }).render()
  assert.equal(image.width, size)
  assert.equal(image.height, size)
  const png = new PNG({ width: size, height: size })
  png.data = image.pixels
  assert(png.data.every((v, i) => i % 4 !== 3 || v === 255))
  emit(file, PNG.sync.write(png, { colorType: 2 }))
}

// Adaptive icon layers use a 108 dp canvas and a 66 dp safe circle.
const foreground = `<g transform="translate(25 25) scale(${58 / 24})">${regular.svg}</g>`
safeMark(svg(432, foreground, 108), 33 / 108)
emit(mobile + 'android/foreground.svg', svg(108, foreground, 108))
emit(
  mobile + 'android/monochrome.svg',
  svg(
    108,
    foreground.replaceAll(/stroke="#[\da-f]+"/gi, 'stroke="#000000"'),
    108,
  ),
)
emit(
  mobile + 'android/background.svg',
  svg(108, '<rect width="108" height="108" fill="#FFFFFF"/>', 108),
)
