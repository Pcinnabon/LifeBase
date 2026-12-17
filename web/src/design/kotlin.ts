// Turns the design tokens into Kotlin for the Compose Multiplatform theme
// (mobile/designsystem/.../Tokens.kt). Material 3 roles become a ColorScheme; the
// focus colour, the sections' colours and the rating scale become LifeBaseColors.

import { type ColorRole, type Theme, type Tokens } from './tokens.ts'
import { GENERATED_NOTICE } from './css.ts'

export const KOTLIN_PACKAGE = 'lifebase.designsystem'

/** Roles LifeBase does not define, mapped to the ones it does, so no Material default leaks in. */
const DERIVED_ROLES: Record<string, ColorRole> = {
  secondary: 'primary',
  onSecondary: 'onPrimary',
  secondaryContainer: 'primaryContainer',
  onSecondaryContainer: 'onPrimaryContainer',
  tertiary: 'primary',
  onTertiary: 'onPrimary',
  tertiaryContainer: 'primaryContainer',
  onTertiaryContainer: 'onPrimaryContainer',
  inversePrimary: 'onPrimaryContainer',
  // No tint over raised surfaces: the surfaces carry their own colours.
  surfaceTint: 'surface',
  surfaceBright: 'surfaceContainer',
  surfaceDim: 'surface',
  surfaceContainerLowest: 'surfaceContainer',
  surfaceContainerLow: 'surfaceContainer',
  surfaceContainerHighest: 'surfaceContainerHigh',
}

/** Roles that are not part of Material's ColorScheme. */
const EXTRA_ROLES: readonly string[] = ['focus']

export function kotlinColor(hex: string): string {
  return `Color(0xFF${hex.slice(1)})`
}

function pascal(name: string): string {
  return name[0].toUpperCase() + name.slice(1)
}

function float(n: number): string {
  return `${Number.isInteger(n) ? n.toFixed(1) : n}f`
}

function colorScheme(name: string, theme: Theme): string {
  const args: string[] = []
  for (const [role, hex] of Object.entries(theme.color)) {
    if (!EXTRA_ROLES.includes(role)) {
      args.push(`    ${role} = ${kotlinColor(hex)},`)
    }
  }
  for (const [role, source] of Object.entries(DERIVED_ROLES)) {
    args.push(`    ${role} = ${kotlinColor(theme.color[source])},`)
  }
  return [
    `val ${pascal(name)}ColorScheme: ColorScheme = ${theme.mode}ColorScheme(`,
    ...args,
    ')',
  ].join('\n')
}

function extraColors(name: string, theme: Theme): string {
  const lines = [
    `val ${pascal(name)}LifeBaseColors: LifeBaseColors = LifeBaseColors(`,
  ]
  lines.push(`    focus = ${kotlinColor(theme.color.focus)},`)
  for (const [section, c] of Object.entries(theme.section)) {
    lines.push(
      `    ${section} = SectionColors(`,
      `        color = ${kotlinColor(c.color)},`,
      `        onColor = ${kotlinColor(c.onColor)},`,
      `        container = ${kotlinColor(c.container)},`,
      `        onContainer = ${kotlinColor(c.onContainer)},`,
      '    ),',
    )
  }
  lines.push('    rating = listOf(')
  for (const r of theme.rating) {
    lines.push(
      `        ToneColors(container = ${kotlinColor(r.container)}, onContainer = ${kotlinColor(r.onContainer)}),`,
    )
  }
  lines.push('    ),', ')')
  return lines.join('\n')
}

export function renderKotlin(tokens: Tokens): string {
  const sections = Object.keys(tokens.themes.light.section)
  const { font, radius, motion } = tokens
  const out = [
    `// ${GENERATED_NOTICE}`,
    `package ${KOTLIN_PACKAGE}`,
    '',
    'import androidx.compose.animation.core.CubicBezierEasing',
    'import androidx.compose.material3.ColorScheme',
    'import androidx.compose.material3.darkColorScheme',
    'import androidx.compose.material3.lightColorScheme',
    'import androidx.compose.runtime.Immutable',
    'import androidx.compose.ui.graphics.Color',
    'import androidx.compose.ui.unit.dp',
    '',
    "/** A section's colour: a fill with its text, and a soft background with coloured text. */",
    '@Immutable',
    'data class SectionColors(',
    '    val color: Color,',
    '    val onColor: Color,',
    '    val container: Color,',
    '    val onContainer: Color,',
    ')',
    '',
    '/** A soft background with its coloured text. */',
    '@Immutable',
    'data class ToneColors(val container: Color, val onContainer: Color)',
    '',
    "/** Colours beyond Material's ColorScheme. `rating[0]` is rating 1. */",
    '@Immutable',
    'data class LifeBaseColors(',
    '    val focus: Color,',
    ...sections.map((s) => `    val ${s}: SectionColors,`),
    '    val rating: List<ToneColors>,',
    ')',
    '',
  ]
  for (const [name, theme] of Object.entries(tokens.themes)) {
    out.push(colorScheme(name, theme), '', extraColors(name, theme), '')
  }
  out.push(
    'object LifeBaseRadius {',
    `    val Element = ${radius.element}.dp`,
    `    val Row = ${radius.row}.dp`,
    `    val Card = ${radius.card}.dp`,
    '}',
    '',
    '/** Font families and weights; the font files are bundled with each app. */',
    'object LifeBaseFonts {',
    `    const val HEADING_FAMILY = "${font.heading.family}"`,
    `    const val HEADING_WEIGHT = ${font.heading.weight}`,
    `    const val BODY_FAMILY = "${font.body.family}"`,
    `    const val BODY_WEIGHT = ${font.body.weight}`,
    '}',
    '',
    'object LifeBaseMotion {',
    ...Object.entries(motion.duration).map(
      ([n, ms]) =>
        `    const val ${n.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()}_MILLIS = ${ms}`,
    ),
    ...Object.entries(motion.easing).map(
      ([n, c]) =>
        `    val Ease${pascal(n)} = CubicBezierEasing(${c.map(float).join(', ')})`,
    ),
    '}',
    '',
  )
  return out.join('\n')
}
