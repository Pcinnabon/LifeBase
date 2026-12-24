import type { CSSProperties } from 'react'

/** The share of the present stretch that has passed, for the line and the ring. */
export function elapsedStyle(share: number): CSSProperties {
  const style: Record<string, string> = { '--elapsed': `${share * 100}%` }
  return style
}
