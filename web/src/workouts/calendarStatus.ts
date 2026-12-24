import type { CalendarStatus } from '@/api/generated'

/** How each day's status is drawn: a dot in the month and in the list. */
export const STATUS_DOT: Record<CalendarStatus, string> = {
  done: 'bg-workouts',
  partial: 'bg-workouts/40',
  open: 'border-2 border-workouts',
  skipped_unable: 'bg-muted-foreground/40',
  skipped_unwilling: 'bg-muted-foreground',
  missed: 'bg-destructive',
  planned: 'border border-muted-foreground',
}

/** Statuses in the legend, in this order. */
export const LEGEND: CalendarStatus[] = [
  'done',
  'partial',
  'skipped_unable',
  'skipped_unwilling',
  'missed',
  'planned',
]

/** Reasons a missed day can get, in the order they are offered. */
export const REASONS = ['skipped_unable', 'skipped_unwilling'] as const

export type Reason = (typeof REASONS)[number]

export function isMissed(status: CalendarStatus): boolean {
  return status === 'missed' || (REASONS as readonly string[]).includes(status)
}
