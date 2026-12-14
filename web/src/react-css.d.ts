// Makes this file a module, so the block below adds to React's types instead of
// replacing them.
import type { CSSProperties as ReactCSSProperties } from 'react'

declare module 'react' {
  /** CSS custom properties in inline styles, such as the chart's colours. */
  interface CSSProperties {
    [property: `--${string}`]: string | number | undefined
  }
}

/** Inline styles that may set CSS custom properties. */
export type StyleWithVariables = ReactCSSProperties
