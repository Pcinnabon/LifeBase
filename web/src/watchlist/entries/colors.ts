import type { CSSProperties } from 'react'
import type { LabelColor } from '@/api/generated'

/*
 * Colours of labels and ratings, named after the design tokens (design/tokens.json), so
 * both themes come from the tokens. Class names are written out in full so Tailwind
 * finds them.
 */

/** A label's soft background with its coloured text. */
export const LABEL_CLASSES: Record<LabelColor, string> = {
  gray: 'bg-label-gray-container text-on-label-gray-container',
  red: 'bg-label-red-container text-on-label-red-container',
  orange: 'bg-label-orange-container text-on-label-orange-container',
  yellow: 'bg-label-yellow-container text-on-label-yellow-container',
  green: 'bg-label-green-container text-on-label-green-container',
  teal: 'bg-label-teal-container text-on-label-teal-container',
  blue: 'bg-label-blue-container text-on-label-blue-container',
  purple: 'bg-label-purple-container text-on-label-purple-container',
  pink: 'bg-label-pink-container text-on-label-pink-container',
}

/** The same colour the other way round, for the one that is chosen. */
export const LABEL_CHOSEN_CLASSES: Record<LabelColor, string> = {
  gray: 'bg-on-label-gray-container text-label-gray-container',
  red: 'bg-on-label-red-container text-label-red-container',
  orange: 'bg-on-label-orange-container text-label-orange-container',
  yellow: 'bg-on-label-yellow-container text-label-yellow-container',
  green: 'bg-on-label-green-container text-label-green-container',
  teal: 'bg-on-label-teal-container text-label-teal-container',
  blue: 'bg-on-label-blue-container text-label-blue-container',
  purple: 'bg-on-label-purple-container text-label-purple-container',
  pink: 'bg-on-label-pink-container text-label-pink-container',
}

/** The colours of a rating 1-10, from grey to the section's red, for watchlist.css: the
 * strong fill and the soft one, each with its text. An average takes the nearest one. */
export function scoreStyle(rating: number): CSSProperties {
  const score = Math.min(Math.max(Math.round(rating), 1), 10)
  return Object.fromEntries([
    ['--score', `var(--rating-${score})`],
    ['--on-score', `var(--on-rating-${score})`],
    ['--soft-score', `var(--rating-${score}-container)`],
    ['--on-soft-score', `var(--on-rating-${score}-container)`],
  ])
}
