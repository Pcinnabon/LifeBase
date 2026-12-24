/** The list with one item moved to another place. */
export function moved<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

/** Where a row pulled `by` pixels from its place would land: once its edge is past the
 * middle of another row, it takes that row's place. */
export function landing(
  tops: readonly number[],
  heights: readonly number[],
  from: number,
  by: number,
): number {
  const top = (tops[from] ?? 0) + by
  const bottom = top + (heights[from] ?? 0)
  const middles = tops.map((value, i) => value + (heights[i] ?? 0) / 2)
  const above = middles.findIndex((middle, i) => i < from && top < middle)
  if (above >= 0) return above
  const below = middles.findLastIndex(
    (middle, i) => i > from && bottom > middle,
  )
  return below >= 0 ? below : from
}
