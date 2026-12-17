import type { LabelColor, TitleStatus } from '@/api/generated'

/*
 * Colours of statuses, genres, labels and ratings, as Tailwind classes named after the
 * design tokens (design/tokens.json), so both themes come from the tokens. Class names
 * are written out in full so Tailwind finds them.
 */

/** "Watching" stands out in the Watchlist's colour; the other statuses take its soft tone. */
export const STATUS_CLASSES: Record<TitleStatus, string> = {
  want: 'bg-watchlist-container text-on-watchlist-container',
  now: 'bg-watchlist text-on-watchlist',
  pause: 'bg-watchlist-container text-on-watchlist-container',
  done: 'bg-watchlist-container text-on-watchlist-container',
}

/** Genres are all neutral: colour is left to the labels and the rating. */
export const GENRE_CLASSES = 'bg-muted text-muted-foreground'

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

/** Ratings 1-10 from red through yellow to green: the strong fill with its text. */
const RATING_CLASSES = [
  'bg-rating-1 text-on-rating-1',
  'bg-rating-2 text-on-rating-2',
  'bg-rating-3 text-on-rating-3',
  'bg-rating-4 text-on-rating-4',
  'bg-rating-5 text-on-rating-5',
  'bg-rating-6 text-on-rating-6',
  'bg-rating-7 text-on-rating-7',
  'bg-rating-8 text-on-rating-8',
  'bg-rating-9 text-on-rating-9',
  'bg-rating-10 text-on-rating-10',
]

export function ratingClasses(rating: number): string {
  const index = Math.min(Math.max(Math.round(rating), 1), 10) - 1
  return RATING_CLASSES[index]
}
