/** How a day of the month is drawn when several programs share it. */
import type { CalendarEntry } from '@/api/generated'

export type DayLook = 'done' | 'part' | 'miss' | 'cant' | 'plan'

/** The looks in the order of the legend. */
export const LOOKS: readonly DayLook[] = [
  'done',
  'part',
  'miss',
  'cant',
  'plan',
]

/**
 * One look for all entries of a day. A missed day is what the member may want to act on,
 * so it wins; a day they could not train says nothing next to a workout that took place.
 */
export function lookOf(entries: readonly CalendarEntry[]): DayLook | null {
  const has = (...statuses: CalendarEntry['status'][]) =>
    entries.some(({ status }) => statuses.includes(status))
  if (has('missed', 'skipped_unwilling')) return 'miss'
  if (has('partial', 'open')) return 'part'
  if (has('done')) return has('planned') ? 'part' : 'done'
  if (has('planned')) return 'plan'
  return has('skipped_unable') ? 'cant' : null
}
