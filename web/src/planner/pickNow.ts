import type { PlanItemResponse, PlanWindow } from '@/api/generated'
import { minutesOf } from './clock'

/** Something that starts within so many minutes is what to think of now. */
export const SOON = 15

export type Moment = 'now' | 'soon' | 'important' | 'today' | 'next'

export interface Pick {
  item: PlanItemResponse
  /** Why it is the one. */
  moment: Moment
  /** While something goes on: what starts within a quarter of an hour. */
  then?: PlanItemResponse
}

const WEIGHT = { high: 0, normal: 1, low: 2 } as const
/** From what hour a part of the day has come. */
const OPENS: Record<PlanWindow, number> = {
  any: 0,
  morning: 0,
  day: 12 * 60,
  evening: 17 * 60,
}

const startOf = ({ start }: PlanItemResponse) => minutesOf(start ?? '00:00')
/** A reminder is a moment: it stays for as long as something is "soon". */
const endOf = (item: PlanItemResponse) =>
  startOf(item) + (item.kind === 'reminder' ? SOON : item.duration_min)

/** Smaller comes first, by the first number that differs. */
function first(
  items: PlanItemResponse[],
  rank: (item: PlanItemResponse) => number[],
): PlanItemResponse | undefined {
  return items
    .map((item) => ({ item, by: rank(item) }))
    .sort((a, b) => {
      const at = a.by.findIndex((value, index) => value !== b.by[index])
      return at === -1 ? 0 : a.by[at] - b.by[at]
    })
    .at(0)?.item
}

/**
 * The one thing of the plan that leads Today at this minute:
 *
 * 1. what goes on by the clock (of two, the more important, then the later one);
 * 2. what starts within a quarter of an hour;
 * 3. what is important and has no hour, or whose hour has passed without a mark;
 * 4. what is for today without an hour, once its part of the day has come: what is due
 *    first, then the workout that is higher on the member's list, then the rest as it was
 *    added;
 * 5. what comes next by the clock;
 * 6. what can wait.
 *
 * What only takes up its hours leads nothing: there is nothing to do about it. What waits
 * for its steps gives way to them. `now` is minutes from the local midnight,
 * `place` is where a workout stands on the member's list: it decides between workouts
 * without an hour.
 */
export function pickNow(
  items: PlanItemResponse[],
  now: number,
  today: string,
  place: (item: PlanItemResponse) => number = () => 0,
): Pick | undefined {
  const open = items.filter(
    ({ status, kind }) => status === 'planned' && kind !== 'work',
  )
  const timed = open.filter(({ start }) => start !== null)
  const weight = ({ importance }: PlanItemResponse) => WEIGHT[importance]
  /** Workouts go before the rest, in the member's order. */
  const turn = (item: PlanItemResponse) =>
    item.source_section === 'workouts' ? place(item) : Infinity

  const soon = first(
    timed.filter((item) => {
      const wait = startOf(item) - now
      return wait > 0 && wait <= SOON
    }),
    (item) => [startOf(item), weight(item)],
  )
  const going = first(
    timed.filter((item) => startOf(item) <= now && now < endOf(item)),
    (item) => [weight(item), -startOf(item)],
  )
  if (going) return { item: going, moment: 'now', then: soon }
  if (soon) return { item: soon, moment: 'soon' }

  const loose = open.filter((item) => item.start === null)
  const ready = loose.filter(({ waits_for }) => waits_for === 0)
  const due = ({ due_day }: PlanItemResponse) =>
    due_day !== null && due_day <= today ? 0 : 1
  const important = first(
    [...ready, ...timed.filter((item) => endOf(item) <= now)].filter(
      ({ importance }) => importance === 'high',
    ),
    (item) => [
      due(item),
      item.start === null ? 1 : 0,
      startOf(item),
      turn(item),
    ],
  )
  if (important) return { item: important, moment: 'important' }

  const come = first(
    ready.filter(
      (item) =>
        (item.importance === 'normal' && OPENS[item.window] <= now) ||
        due(item) === 0,
    ),
    (item) => [due(item), turn(item)],
  )
  if (come) return { item: come, moment: 'today' }

  const next = first(
    timed.filter((item) => startOf(item) > now),
    (item) => [startOf(item), weight(item)],
  )
  if (next) return { item: next, moment: 'next' }

  const rest = first(loose, (item) => [
    weight(item),
    OPENS[item.window],
    turn(item),
  ])
  return rest && { item: rest, moment: 'today' }
}
