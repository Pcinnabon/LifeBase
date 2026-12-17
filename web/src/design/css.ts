// Turns the design tokens into CSS custom properties for the website
// (web/src/styles/tokens.css). Colour roles keep their Material 3 names in kebab-case
// (--on-primary-container); index.css maps shadcn/ui's names and Tailwind's theme onto them.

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
  }
  theme.rating.forEach((r, i) => {
    lines.push(
      `  --rating-${i + 1}-container: ${r.container};`,
      `  --on-rating-${i + 1}-container: ${r.onContainer};`,
    )
  })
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

export function renderCss(tokens: Tokens): string {
  const blocks = [
    `/* ${GENERATED_NOTICE} */`,
    commonBlock(tokens),
    // :root and a class have the same specificity: the light theme comes first, so a
    // theme class on <html> wins.
    ...Object.entries(tokens.themes)
      .sort(([a], [b]) => Number(b === 'light') - Number(a === 'light'))
      .map(([name, theme]) => themeBlock(name, theme)),
  ]
  return `${blocks.join('\n\n')}\n`
}
