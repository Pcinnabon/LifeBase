// WCAG 2.2 AA contrast of every theme in design/tokens.json: text 4.5:1, borders of
// controls, the focus ring and the rating fills 3:1 (WCAG 1.4.3 and 1.4.11). Coloured
// text on its own soft background keeps the project's stricter 5.5:1 (5.4:1 for the
// rating scale), chosen in step 9.2 so coloured labels read as easily as plain text.

import { describe, expect, it } from 'vitest'
import raw from '../../../design/tokens.json'
import { contrastRatio } from './contrast.ts'
import { parseTokens, type Theme } from './tokens.ts'

const TEXT = 4.5
const NON_TEXT = 3
const COLOURED_TEXT = 5.5
const RATING_TEXT = 5.4

interface Pair {
  name: string
  fg: string
  bg: string
  min: number
}

function pairs(theme: Theme): Pair[] {
  const c = theme.color
  const backgrounds = {
    background: c.background,
    surfaceContainer: c.surfaceContainer,
    surfaceContainerHigh: c.surfaceContainerHigh,
  }
  const list: Pair[] = []
  const add = (name: string, fg: string, bg: string, min: number) =>
    list.push({ name, fg, bg, min })
  // Text that may sit on any surface: plain, secondary, links, errors and coloured text.
  const anywhere: Record<string, string> = {
    onSurface: c.onSurface,
    onSurfaceVariant: c.onSurfaceVariant,
    onPrimaryContainer: c.onPrimaryContainer,
    error: c.error,
  }
  for (const [s, v] of Object.entries(theme.section)) {
    anywhere[`${s}.onContainer`] = v.onContainer
  }
  for (const [fgName, fg] of Object.entries(anywhere)) {
    for (const [bgName, bg] of Object.entries(backgrounds)) {
      add(`${fgName} on ${bgName}`, fg, bg, TEXT)
    }
  }
  for (const [bgName, bg] of Object.entries(backgrounds)) {
    add(`outline on ${bgName}`, c.outline, bg, NON_TEXT)
    add(`focus on ${bgName}`, c.focus, bg, NON_TEXT)
  }
  add('onPrimary on primary', c.onPrimary, c.primary, TEXT)
  add(
    'onPrimaryContainer on primaryContainer',
    c.onPrimaryContainer,
    c.primaryContainer,
    COLOURED_TEXT,
  )
  add(
    'inverseOnSurface on inverseSurface',
    c.inverseOnSurface,
    c.inverseSurface,
    TEXT,
  )
  add('onError on error', c.onError, c.error, TEXT)
  add(
    'onErrorContainer on errorContainer',
    c.onErrorContainer,
    c.errorContainer,
    TEXT,
  )
  for (const [s, v] of Object.entries(theme.section)) {
    add(`${s}.onColor on ${s}.color`, v.onColor, v.color, TEXT)
    if (v.strong) {
      add(`${s}.strong`, v.strong.onColor, v.strong.color, TEXT)
    }
    add(
      `${s}.onContainer on ${s}.container`,
      v.onContainer,
      v.container,
      COLOURED_TEXT,
    )
  }
  theme.rating.forEach((r, i) => {
    const n = i + 1
    add(`rating ${n} soft`, r.onContainer, r.container, RATING_TEXT)
    add(`onRating ${n} on rating ${n}`, r.onColor, r.color, TEXT)
    // A rating's fill (a stripe beside a poster) stands out from the card it sits on.
    add(
      `rating ${n} on surfaceContainer`,
      r.color,
      c.surfaceContainer,
      NON_TEXT,
    )
  })
  for (const [l, v] of Object.entries(theme.label)) {
    add(`label ${l}`, v.onContainer, v.container, COLOURED_TEXT)
  }
  return list
}

const tokens = parseTokens(raw)

describe.each(Object.entries(tokens.themes))('theme %s', (_, theme) => {
  it('meets the contrast minimums', () => {
    const failures = pairs(theme)
      .map((p) => ({ ...p, ratio: contrastRatio(p.fg, p.bg) }))
      .filter((p) => p.ratio < p.min)
      .map((p) => `${p.name}: ${p.ratio.toFixed(2)} < ${p.min}`)
    expect(failures).toEqual([])
  })
})

describe('contrastRatio', () => {
  it('follows the WCAG formula', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21)
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBe(1)
    // A known value: #767676 is the lightest grey with 4.5:1 on white.
    expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2)
  })
})
