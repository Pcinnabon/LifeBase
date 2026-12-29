export interface Lane {
  /** Which of the columns, from the left. */
  lane: number
  /** Into how many columns the hour is divided. */
  of: number
}

/** Things at the same time stand side by side: a column for every span of minutes, as few
 * as are needed. A group without a break shares its number of columns. */
export function lanesOf(
  spans: readonly (readonly [from: number, to: number])[],
): Lane[] {
  const lanes = spans.map((): Lane => ({ lane: 0, of: 1 }))
  const order = spans
    .map((_, index) => index)
    .sort((a, b) => spans[a][0] - spans[b][0] || spans[b][1] - spans[a][1])
  let group: number[] = []
  /** The minute until which each column is taken. */
  let ends: number[] = []
  const close = () => {
    for (const index of group) lanes[index].of = ends.length
    group = []
    ends = []
  }
  for (const index of order) {
    const [from, to] = spans[index]
    if (ends.every((end) => end <= from)) close()
    const free = ends.findIndex((end) => end <= from)
    const lane = free === -1 ? ends.length : free
    ends[lane] = to
    lanes[index].lane = lane
    group.push(index)
  }
  close()
  return lanes
}
