import type {
  PlanDayResponse,
  PlanGap,
  PlanItemResponse,
} from '@/api/generated'
import { minutesOf } from './clock'

type Entry =
  | { at: number; item: PlanItemResponse }
  | { at: number; gap: PlanGap }
  | { at: number; work: { start: string; end: string } }

/** Everything of the day in the order of the clock. At the same minute the working day
 * stands before what is inside it. */
export function entriesOf({ timed, gaps, work }: PlanDayResponse): Entry[] {
  const rank = (entry: Entry) => ('work' in entry ? 0 : 'item' in entry ? 1 : 2)
  return [
    ...(work ? [{ at: minutesOf(work.start), work }] : []),
    ...timed.map((item) => ({ at: minutesOf(item.start ?? '00:00'), item })),
    ...gaps.map((gap) => ({ at: minutesOf(gap.start), gap })),
  ].sort((a, b) => a.at - b.at || rank(a) - rank(b))
}
