import { describe, expect, it } from 'vitest'
import raw from '../../../design/tokens.json'
import {
  GENERATED_NOTICE,
  renderCss,
  themeSelector,
  webFontStack,
} from './css.ts'
import { kotlinColor, renderKotlin } from './kotlin.ts'
import { kebab, parseTokens } from './tokens.ts'

const clone = (): Record<string, any> =>
  structuredClone(raw) as Record<string, any>

describe('parseTokens', () => {
  it('reads the committed tokens', () => {
    const tokens = parseTokens(raw)
    expect(Object.keys(tokens.themes)).toEqual(['light', 'dark'])
    expect(tokens.themes.dark.rating).toHaveLength(10)
  })

  it.each([
    [
      'a lower-case colour',
      (t: any) => (t.themes.light.color.primary = '#a1e645'),
      'themes.light.color.primary',
    ],
    [
      'a missing role',
      (t: any) => delete t.themes.dark.color.focus,
      'themes.dark.color.focus',
    ],
    [
      'an unknown role',
      (t: any) => (t.themes.light.color.accent = '#000000'),
      'unknown colour role',
    ],
    [
      'a wrong mode',
      (t: any) => (t.themes.dark.mode = 'dim'),
      'themes.dark.mode',
    ],
    [
      'a short rating scale',
      (t: any) => t.themes.light.rating.pop(),
      'themes.light.rating',
    ],
    [
      'a missing section',
      (t: any) => delete t.themes.dark.section.health,
      'the same names in "section"',
    ],
    [
      'a rating without its fill',
      (t: any) => delete t.themes.dark.rating[4].color,
      'themes.dark.rating[4].color',
    ],
    [
      'a missing label colour',
      (t: any) => delete t.themes.dark.label.pink,
      'the same names in "label"',
    ],
    [
      'a kebab-case section',
      (t: any) => (t.themes.light.section['my-section'] = {}),
      'camelCase',
    ],
    [
      'a missing colour of the drawings',
      (t: any) => delete t.themes.dark.art.leaf,
      'the same names in "art"',
    ],
    ['no dark theme', (t: any) => delete t.themes.dark, 'themes.dark'],
    [
      'a light theme in dark mode',
      (t: any) => (t.themes.light.mode = 'dark'),
      'themes.light',
    ],
    [
      'an empty font',
      (t: any) => (t.font.body.family = ''),
      'font.body.family',
    ],
    ['a zero radius', (t: any) => (t.radius.card = 0), 'radius.card'],
    [
      'a bad curve',
      (t: any) => (t.motion.easing.out = [1, 2]),
      'motion.easing.out',
    ],
    ['a list for an object', (t: any) => (t.font = []), 'font'],
  ])('rejects %s', (_, change, message) => {
    const t = clone()
    change(t)
    expect(() => parseTokens(t)).toThrow(message)
  })

  it('accepts an extra theme', () => {
    const t = clone()
    t.themes.contrast = structuredClone(t.themes.dark)
    expect(Object.keys(parseTokens(t).themes)).toContain('contrast')
  })
})

describe('renderCss', () => {
  const css = renderCss(parseTokens(raw))

  it('writes every theme with roles, sections and ratings', () => {
    expect(css).toContain(
      ':root {\n  color-scheme: light;\n  --primary: #A1E645;',
    )
    expect(css).toContain('.dark {\n  color-scheme: dark;')
    expect(css).toContain('--on-workouts-container: #1A43D9;')
    expect(css).toContain('--on-rating-10-container: #8A0C16;')
    expect(css).toContain('--rating-1: #6B6F78;')
    expect(css).toContain('--art-leaf: #6FB024;')
    // The pencil of a field takes the outline colour of its theme.
    expect(css).toContain("stroke='%23787D87'")
    expect(css).toContain("stroke='%236E737D'")
    expect(css).toContain('--on-label-teal-container: #006969;')
    expect(css).toContain(
      "--font-family-heading: 'Unbounded Variable', system-ui, sans-serif;",
    )
    expect(css).toContain('--shape-element: 4px;')
    expect(css).toContain('--motion-ease-out: cubic-bezier(0.33, 1, 0.68, 1);')
  })

  it('names the palettes for Tailwind', () => {
    expect(css.startsWith(`/* ${GENERATED_NOTICE} */\n\n@theme inline {`)).toBe(
      true,
    )
    expect(css).toContain('  --color-on-workouts: var(--on-workouts);')
    expect(css).toContain('  --color-rating-10: var(--rating-10);')
    expect(css).toContain('  --color-tone: var(--tone);')
    expect(css).toContain(
      "[data-section='health'] {\n  --tone: var(--health-strong);\n  --on-tone: var(--on-health-strong);",
    )
    expect(css).toContain(':root {\n  --tone: var(--primary);')
    expect(css).toContain(
      '  --color-on-label-gray-container: var(--on-label-gray-container);',
    )
  })

  it('puts the light theme first, whatever the order in the file', () => {
    const t = clone()
    t.themes = { dark: t.themes.dark, light: t.themes.light }
    const out = renderCss(parseTokens(t))
    expect(out.indexOf('color-scheme: light')).toBeLessThan(
      out.indexOf('color-scheme: dark'),
    )
  })

  it('names selectors and fonts', () => {
    expect(themeSelector('light')).toBe(':root')
    expect(themeSelector('contrast')).toBe('.contrast')
    expect(webFontStack('Golos Text')).toBe(
      "'Golos Text Variable', system-ui, sans-serif",
    )
    expect(kebab('onPrimaryContainer')).toBe('on-primary-container')
  })
})

describe('renderKotlin', () => {
  const kt = renderKotlin(parseTokens(raw))

  it('writes Material colour schemes with no Material defaults left', () => {
    expect(kt).toContain(
      'val LightColorScheme: ColorScheme = lightColorScheme(',
    )
    expect(kt).toContain('val DarkColorScheme: ColorScheme = darkColorScheme(')
    expect(kt).toContain('    secondary = Color(0xFFA1E645),')
    expect(kt).not.toMatch(/ {4}focus = Color\(0xFF44670D\),\n {4}error/)
  })

  it('writes the sections, ratings, labels, shapes, fonts and motion', () => {
    expect(kt).toContain('    val workouts: ColorSet,')
    expect(kt).toContain('    val purple: ToneColors,')
    expect(kt).toContain('    label = LabelColors(')
    expect(kt).toContain('        leaf = Color(0xFF6FB024),')
    expect(kt).toContain(
      'val DarkLifeBaseColors: LifeBaseColors = LifeBaseColors(',
    )
    expect(kt).toContain(
      'ColorSet(color = Color(0xFFB71520), onColor = Color(0xFFFFFFFF), container = Color(0xFFFFC3BE), onContainer = Color(0xFF8A0C16)),',
    )
    expect(kt).toContain('    val Card = 6.dp')
    expect(kt).toContain('    const val HEADING_FAMILY = "Unbounded"')
    expect(kt).toContain('    const val PRESS_MILLIS = 120')
    expect(kt).toContain(
      '    val EaseOut = CubicBezierEasing(0.33f, 1.0f, 0.68f, 1.0f)',
    )
    expect(kotlinColor('#0E0F12')).toBe('Color(0xFF0E0F12)')
  })
})
