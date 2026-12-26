const DAY = 24 * 60 * 60 * 1000

/** A day as a number, so that the chart keeps the real distance between days. */
export const timeOf = (isoDate: string) => Date.parse(`${isoDate}T00:00:00Z`)

/** The day halfway between two, or null when there is none between them. */
export function middleDay(first: string, last: string): string | null {
  const days = Math.floor((timeOf(last) - timeOf(first)) / DAY / 2)
  return days > 0
    ? new Date(timeOf(first) + days * DAY).toISOString().slice(0, 10)
    : null
}

/** 1, 2, 5, 10, 20, 50...: the smallest step that fits the range into two. */
function stepFor(range: number): number {
  for (let power = 1; ; power *= 10) {
    for (const step of [power, power * 2, power * 5]) {
      if (range / step <= 2) return step
    }
  }
}

/** The scale of the weights: whole kilograms at even steps, with the goal always in it.
 * The goal's line has a label of its own, so its value is not repeated. */
export function chartScale(weights: readonly number[], goal: number | null) {
  const values = goal === null ? weights : [...weights, goal]
  const min = Math.min(...values)
  const max = Math.max(...values)
  const step = stepFor(max - min)
  const low = Math.floor(min / step) * step
  const high = Math.max(Math.ceil(max / step) * step, low + step)
  const ticks: number[] = []
  for (let tick = low; tick <= high; tick += step) {
    if (tick !== goal) ticks.push(tick)
  }
  return { low, high, ticks }
}

/**
 * The margin over a scale that leaves `needed` pixels above a line. The line stands at
 * `share` of the scale from its top, and the margin with the scale takes `height`.
 */
export function roomFor(needed: number, share: number, height: number): number {
  if (share >= 1) return 0
  return Math.max(0, Math.ceil((needed - share * height) / (1 - share)))
}
