import type {
  PlanCalendarDay,
  PlanDayResponse,
  PlanGap,
  PlanItemResponse,
} from '@/api/generated'
import { minutesOf } from './clock'

/** `ahead`: the next time of an errand that repeats. It only leads to its errand. */
export interface Shown {
  item: PlanItemResponse
  ahead: boolean
}

type Entry = (Shown & { at: number }) | { at: number; gap: PlanGap }

const shownOf = (
  items: PlanItemResponse[],
  ahead: PlanItemResponse[],
): Shown[] => [
  ...items.map((item) => ({ item, ahead: false })),
  ...ahead.map((item) => ({ item, ahead: true })),
]

const startOf = ({ item }: Shown) =>
  item.start === null ? Infinity : minutesOf(item.start)

/** Everything of the day in the order of the clock. At the same minute the working hours
 * stand before what is inside them, and free time is the last. */
export function entriesOf({ timed, ahead, gaps }: PlanDayResponse): Entry[] {
  const rank = (entry: Entry) =>
    'gap' in entry ? 2 : entry.item.kind === 'work' ? 0 : 1
  return [
    ...shownOf(
      timed,
      ahead.filter(({ start }) => start !== null),
    ).map((shown) => ({ ...shown, at: startOf(shown) })),
    ...gaps.map((gap) => ({ at: minutesOf(gap.start), gap })),
  ].sort((a, b) => a.at - b.at || rank(a) - rank(b))
}

/** What has no hour on this day. */
export const untimedOf = ({ untimed, ahead }: PlanDayResponse): Shown[] =>
  shownOf(
    untimed,
    ahead.filter(({ start }) => start === null),
  )

/** A day of the calendar: by the hour, then what has none. */
export const calendarOf = ({ items, ahead }: PlanCalendarDay): Shown[] =>
  shownOf(items, ahead).sort((a, b) => {
    const [one, other] = [startOf(a), startOf(b)]
    return one === other ? 0 : one - other
  })
