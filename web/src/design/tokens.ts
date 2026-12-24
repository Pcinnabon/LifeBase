// The shape of design/tokens.json, the single source of the design for every client,
// and a check that a file has that shape. The generators (css.ts, kotlin.ts) and the
// contrast test read the tokens through parseTokens, so a typo in the file fails loudly.

/** Material 3 colour roles every theme defines (plus `focus`, the focus ring). */
export const COLOR_ROLES = [
  'primary',
  'onPrimary',
  'primaryContainer',
  'onPrimaryContainer',
  'background',
  'onBackground',
  'surface',
  'onSurface',
  'surfaceVariant',
  'onSurfaceVariant',
  'surfaceContainer',
  'surfaceContainerHigh',
  'inverseSurface',
  'inverseOnSurface',
  'outline',
  'outlineVariant',
  'focus',
  'error',
  'onError',
  'errorContainer',
  'onErrorContainer',
  'scrim',
] as const

export type ColorRole = (typeof COLOR_ROLES)[number]

/** A soft background with its coloured text. */
export interface ToneColor {
  container: string
  onContainer: string
}

/** A fill with its text, and a soft background with coloured text. */
export interface ColorSet extends ToneColor {
  color: string
  onColor: string
}

/** A section's colours. `strong` is the fill of its bar and buttons when `color` is too
 * light for them (a chart line keeps `color`). */
export interface SectionColor extends ColorSet {
  strong?: { color: string; onColor: string }
}

export interface Theme {
  mode: 'light' | 'dark'
  color: Record<ColorRole, string>
  /** Each section's colour. */
  section: Record<string, SectionColor>
  /** Ratings 1-10, index 0 is rating 1: a soft tone and a strong fill. */
  rating: ColorSet[]
  /** Colours of the drawings: a calmer lime in the dark theme, leaves, stars. */
  art: Record<string, string>
  /** Colours a member can give a watchlist label (the API's label colour codes). */
  label: Record<string, ToneColor>
}

export interface Tokens {
  font: {
    heading: { family: string; weight: number }
    body: { family: string; weight: number }
  }
  radius: { element: number; row: number; card: number }
  motion: {
    duration: Record<string, number>
    easing: Record<string, [number, number, number, number]>
  }
  themes: Record<string, Theme>
}

const HEX = /^#[0-9A-F]{6}$/

class TokenError extends Error {}

function fail(path: string, message: string): never {
  throw new TokenError(`${path}: ${message}`)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function object(value: unknown, path: string): Record<string, unknown> {
  if (!isObject(value)) fail(path, 'expected an object')
  return value
}

function hex(value: unknown, path: string): string {
  if (typeof value !== 'string' || !HEX.test(value)) {
    fail(path, 'expected a colour like #1A2B3C (upper case)')
  }
  return value
}

function positive(value: unknown, path: string): number {
  if (typeof value !== 'number' || !(value > 0)) {
    fail(path, 'expected a positive number')
  }
  return value
}

function identifier(key: string, path: string): string {
  if (!/^[a-z][a-zA-Z0-9]*$/.test(key)) {
    fail(path, 'names are camelCase Latin letters and digits')
  }
  return key
}

function tone(value: unknown, path: string): ToneColor {
  const t = object(value, path)
  return {
    container: hex(t.container, `${path}.container`),
    onContainer: hex(t.onContainer, `${path}.onContainer`),
  }
}

function colorSet(value: unknown, path: string): ColorSet {
  const s = object(value, path)
  return {
    color: hex(s.color, `${path}.color`),
    onColor: hex(s.onColor, `${path}.onColor`),
    ...tone(s, path),
  }
}

function sectionColor(value: unknown, path: string): SectionColor {
  const s = object(value, path)
  if (s.strong === undefined) return colorSet(value, path)
  const strong = object(s.strong, `${path}.strong`)
  return {
    ...colorSet(value, path),
    strong: {
      color: hex(strong.color, `${path}.strong.color`),
      onColor: hex(strong.onColor, `${path}.strong.onColor`),
    },
  }
}

/** A map of named colours, such as the sections or the label colours. */
function named<T>(
  value: unknown,
  path: string,
  read: (value: unknown, path: string) => T,
): Record<string, T> {
  const out: Record<string, T> = {}
  for (const [name, raw] of Object.entries(object(value, path))) {
    const p = `${path}.${identifier(name, `${path}.${name}`)}`
    out[name] = read(raw, p)
  }
  return out
}

function parseTheme(value: unknown, path: string): Theme {
  const theme = object(value, path)
  if (theme.mode !== 'light' && theme.mode !== 'dark') {
    fail(`${path}.mode`, 'expected "light" or "dark"')
  }
  const colors = object(theme.color, `${path}.color`)
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- every role is filled in just below
  const color = {} as Record<ColorRole, string>
  for (const role of COLOR_ROLES) {
    color[role] = hex(colors[role], `${path}.color.${role}`)
  }
  for (const key of Object.keys(colors)) {
    if (!(COLOR_ROLES as readonly string[]).includes(key)) {
      fail(`${path}.color.${key}`, 'unknown colour role')
    }
  }
  const section = named(theme.section, `${path}.section`, sectionColor)
  if (!Array.isArray(theme.rating) || theme.rating.length !== 10) {
    fail(`${path}.rating`, 'expected 10 colours, for ratings 1-10')
  }
  const rating = theme.rating.map((r, i) => colorSet(r, `${path}.rating[${i}]`))
  const art = named(theme.art, `${path}.art`, hex)
  const label = named(theme.label, `${path}.label`, tone)
  return { mode: theme.mode, color, section, rating, art, label }
}

/** Checks the raw content of design/tokens.json and returns it typed. */
export function parseTokens(raw: unknown): Tokens {
  const root = object(raw, 'tokens')
  const font = object(root.font, 'font')
  const fontOf = (key: 'heading' | 'body') => {
    const f = object(font[key], `font.${key}`)
    if (typeof f.family !== 'string' || f.family === '') {
      fail(`font.${key}.family`, 'expected a font family name')
    }
    return {
      family: f.family,
      weight: positive(f.weight, `font.${key}.weight`),
    }
  }
  const radius = object(root.radius, 'radius')
  const motion = object(root.motion, 'motion')
  const duration: Record<string, number> = {}
  for (const [k, v] of Object.entries(
    object(motion.duration, 'motion.duration'),
  )) {
    duration[identifier(k, `motion.duration.${k}`)] = positive(
      v,
      `motion.duration.${k}`,
    )
  }
  const easing: Record<string, [number, number, number, number]> = {}
  for (const [k, v] of Object.entries(object(motion.easing, 'motion.easing'))) {
    identifier(k, `motion.easing.${k}`)
    if (
      !Array.isArray(v) ||
      v.length !== 4 ||
      !v.every((n) => typeof n === 'number')
    ) {
      fail(
        `motion.easing.${k}`,
        'expected a cubic Bézier curve [x1, y1, x2, y2]',
      )
    }
    easing[k] = [v[0], v[1], v[2], v[3]]
  }

  const themes: Record<string, Theme> = {}
  for (const [name, value] of Object.entries(object(root.themes, 'themes'))) {
    themes[identifier(name, `themes.${name}`)] = parseTheme(
      value,
      `themes.${name}`,
    )
  }
  if (!themes.light || themes.light.mode !== 'light') {
    fail('themes.light', 'a light theme is required')
  }
  if (!themes.dark || themes.dark.mode !== 'dark') {
    fail('themes.dark', 'a dark theme is required')
  }
  // Every theme colours the same sections, drawings and labels, so a client can switch
  // themes safely.
  for (const group of ['section', 'art', 'label'] as const) {
    const names = Object.keys(themes.light[group]).sort().join()
    for (const [name, theme] of Object.entries(themes)) {
      if (Object.keys(theme[group]).sort().join() !== names) {
        fail(
          `themes.${name}.${group}`,
          `every theme must define the same names in "${group}"`,
        )
      }
    }
  }

  return {
    font: { heading: fontOf('heading'), body: fontOf('body') },
    radius: {
      element: positive(radius.element, 'radius.element'),
      row: positive(radius.row, 'radius.row'),
      card: positive(radius.card, 'radius.card'),
    },
    motion: { duration, easing },
    themes,
  }
}

/** camelCase to kebab-case: onPrimaryContainer -> on-primary-container. */
export function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
}
