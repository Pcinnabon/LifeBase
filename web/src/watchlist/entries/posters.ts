/**
 * TMDB serves posters in fixed widths: w92 for rows, w342 for tiles (sharp on phones at
 * 2x and 3x), w780 for the card of a title. Loaded by the browser, allowed by the CSP.
 */
export function posterUrl(
  path: string,
  size: 'w92' | 'w185' | 'w342' | 'w780',
): string {
  return `https://image.tmdb.org/t/p/${size}${path}`
}
