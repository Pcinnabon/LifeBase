// Turns the design tokens into CSS custom properties for the website
// (web/src/styles/tokens.css). Colour roles keep their Material 3 names in kebab-case
// (--on-primary-container); index.css maps shadcn/ui's names and Tailwind's theme onto them.
// The named palettes (sections, ratings, labels) also get their Tailwind colour names
// here (bg-workouts, text-on-rating-7, bg-label-red-container), since they grow with
// the tokens. Controls take the "tone" (bg-tone, bg-tone-container): the brand, or the
// section's colour inside an element with data-section="workouts".

import { COLOR_ROLES, kebab, type Theme, type Tokens } from './tokens.ts'

export const GENERATED_NOTICE =
  'Generated from design/tokens.json by `npm --prefix web run tokens:generate`. Do not edit.'

/** The light theme is the default (:root); any other theme is a class on <html>. */
export function themeSelector(name: string): string {
  return name === 'light' ? ':root' : `.${name}`
}

/** A web font family from @fontsource-variable is named "<family> Variable". */
export function webFontStack(family: string): string {
  return `'${family} Variable', system-ui, sans-serif`
}

/** The pencil at the end of a text field: a background image cannot read a variable. */
function pencil(color: string): string {
  return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23${color.slice(1)}' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z'/%3E%3C/svg%3E")`
}

function themeBlock(name: string, theme: Theme): string {
  const lines = [`  color-scheme: ${theme.mode};`]
  for (const role of COLOR_ROLES) {
    lines.push(`  --${kebab(role)}: ${theme.color[role]};`)
  }
  for (const [section, c] of Object.entries(theme.section)) {
    const s = kebab(section)
    lines.push(
      `  --${s}: ${c.color};`,
      `  --on-${s}: ${c.onColor};`,
      `  --${s}-container: ${c.container};`,
      `  --on-${s}-container: ${c.onContainer};`,
    )
    if (c.strong) {
      lines.push(
        `  --${s}-strong: ${c.strong.color};`,
        `  --on-${s}-strong: ${c.strong.onColor};`,
      )
    }
  }
  theme.rating.forEach((r, i) => {
    lines.push(
      `  --rating-${i + 1}: ${r.color};`,
      `  --on-rating-${i + 1}: ${r.onColor};`,
      `  --rating-${i + 1}-container: ${r.container};`,
      `  --on-rating-${i + 1}-container: ${r.onContainer};`,
    )
  })
  for (const [art, color] of Object.entries(theme.art)) {
    lines.push(`  --art-${kebab(art)}: ${color};`)
  }
  lines.push(`  --pencil: ${pencil(theme.color.outline)};`)
  for (const [label, c] of Object.entries(theme.label)) {
    const l = `label-${kebab(label)}`
    lines.push(
      `  --${l}-container: ${c.container};`,
      `  --on-${l}-container: ${c.onContainer};`,
    )
  }
  return `${themeSelector(name)} {\n${lines.join('\n')}\n}`
}

function commonBlock(tokens: Tokens): string {
  const { font, radius, motion } = tokens
  const lines = [
    `  --font-family-heading: ${webFontStack(font.heading.family)};`,
    `  --font-weight-heading: ${font.heading.weight};`,
    `  --font-family-body: ${webFontStack(font.body.family)};`,
    `  --font-weight-body: ${font.body.weight};`,
    `  --shape-element: ${radius.element}px;`,
    `  --shape-row: ${radius.row}px;`,
    `  --shape-card: ${radius.card}px;`,
  ]
  for (const [name, ms] of Object.entries(motion.duration)) {
    lines.push(`  --motion-duration-${kebab(name)}: ${ms}ms;`)
  }
  for (const [name, curve] of Object.entries(motion.easing)) {
    lines.push(
      `  --motion-ease-${kebab(name)}: cubic-bezier(${curve.join(', ')});`,
    )
  }
  return `:root {\n${lines.join('\n')}\n}`
}

/** The colour variables every theme sets, as Tailwind colour names. */
export function paletteNames(theme: Theme): string[] {
  const names: string[] = []
  for (const section of Object.keys(theme.section)) {
    const s = kebab(section)
    names.push(s, `on-${s}`, `${s}-container`, `on-${s}-container`)
  }
  theme.rating.forEach((_, i) => {
    const r = `rating-${i + 1}`
    names.push(r, `on-${r}`, `${r}-container`, `on-${r}-container`)
  })
  for (const label of Object.keys(theme.label)) {
    const l = `label-${kebab(label)}`
    names.push(`${l}-container`, `on-${l}-container`)
  }
  return names
}

/** The tone of controls: the brand by default, a section's colour inside it. */
const TONE = ['tone', 'on-tone', 'tone-container', 'on-tone-container']

function toneBlock(tokens: Tokens): string {
  const block = (selector: string, from: string[]) =>
    `${selector} {\n${TONE.map((t, i) => `  --${t}: var(--${from[i]});`).join('\n')}\n}`
  const blocks = [
    block(':root', [
      'primary',
      'on-primary',
      'primary-container',
      'on-primary-container',
    ]),
  ]
  for (const [section, c] of Object.entries(tokens.themes.light.section)) {
    const s = kebab(section)
    const fill = c.strong ? `${s}-strong` : s
    blocks.push(
      block(`[data-section='${s}']`, [
        fill,
        `on-${fill}`,
        `${s}-container`,
        `on-${s}-container`,
      ]),
    )
  }
  return blocks.join('\n\n')
}

function tailwindBlock(tokens: Tokens): string {
  const lines = [...TONE, ...paletteNames(tokens.themes.light)].map(
    (name) => `  --color-${name}: var(--${name});`,
  )
  return `@theme inline {\n${lines.join('\n')}\n}`
}

export function renderCss(tokens: Tokens): string {
  const blocks = [
    `/* ${GENERATED_NOTICE} */`,
    tailwindBlock(tokens),
    commonBlock(tokens),
    // :root and a class have the same specificity: the light theme comes first, so a
    // theme class on <html> wins.
    ...Object.entries(tokens.themes)
      .sort(([a], [b]) => Number(b === 'light') - Number(a === 'light'))
      .map(([name, theme]) => themeBlock(name, theme)),
    toneBlock(tokens),
  ]
  return `${blocks.join('\n\n')}\n`
}
