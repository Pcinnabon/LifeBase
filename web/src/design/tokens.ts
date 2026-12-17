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

/** A section's colour: a fill with its text, and a soft background with coloured text. */
export interface SectionColor {
  color: string
  onColor: string
  container: string
  onContainer: string
}

export interface ToneColor {
  container: string
  onContainer: string
}

export interface Theme {
  mode: 'light' | 'dark'
  color: Record<ColorRole, string>
  section: Record<string, SectionColor>
  /** Ratings 1-10, index 0 is rating 1. */
  rating: ToneColor[]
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
  const section: Record<string, SectionColor> = {}
  for (const [name, raw] of Object.entries(
    object(theme.section, `${path}.section`),
  )) {
    const p = `${path}.section.${identifier(name, `${path}.section.${name}`)}`
    const s = object(raw, p)
    section[name] = {
      color: hex(s.color, `${p}.color`),
      onColor: hex(s.onColor, `${p}.onColor`),
      ...tone(s, p),
    }
  }
  if (!Array.isArray(theme.rating) || theme.rating.length !== 10) {
    fail(`${path}.rating`, 'expected 10 tones, for ratings 1-10')
  }
  const rating = theme.rating.map((r, i) => tone(r, `${path}.rating[${i}]`))
  return { mode: theme.mode, color, section, rating }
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
  // Every theme colours the same sections, so a client can switch themes safely.
  const sections = Object.keys(themes.light.section).sort().join()
  for (const [name, theme] of Object.entries(themes)) {
    if (Object.keys(theme.section).sort().join() !== sections) {
      fail(
        `themes.${name}.section`,
        'every theme must define the same sections',
      )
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
