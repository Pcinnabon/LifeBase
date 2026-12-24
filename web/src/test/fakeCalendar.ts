import type {
  BulkStatusUpdate,
  CalendarEntry,
  CalendarStatus,
  WorkoutStart,
} from '@/api/generated'
import { json, type FakeRoutes } from './fakeApi'

export const CALENDAR_TODAY = '2026-03-04'

export function demoEntry(
  day: string,
  status: CalendarStatus,
  changes: Partial<CalendarEntry> = {},
): CalendarEntry {
  return {
    day,
    program_id: '00000000-0000-4000-9000-000000000001',
    program_name: 'Home basics',
    kind: 'program',
    status,
    session_id: status === 'missed' || status === 'planned' ? null : `s-${day}`,
    day_type_name: status === 'missed' || status === 'planned' ? null : 'Day A',
    variant_name:
      status === 'missed' || status === 'planned' ? null : 'Push-ups',
    variant_index: status === 'missed' || status === 'planned' ? null : 0,
    workout_name: status === 'missed' || status === 'planned' ? null : 'Day A',
    letter_index: null,
    short: false,
    done_sets: 0,
    total_sets: 0,
    ...changes,
  }
}

/** The calendar in memory: marking reasons and logging past days change it. */
export function fakeCalendar(initial: CalendarEntry[]): FakeRoutes {
  let entries = [...initial]
  const set = (day: string, programId: string, status: CalendarStatus) => {
    entries = entries.map((entry) =>
      entry.day === day && entry.program_id === programId
        ? { ...entry, status }
        : entry,
    )
  }
  return ({ method, path, body }) => {
    if (
      path.split('?')[0] === '/api/v1/workouts/calendar' &&
      method === 'GET'
    ) {
      return json(200, {
        from: '2026-02-23',
        to: '2026-04-05',
        today: CALENDAR_TODAY,
        entries,
      })
    }
    if (path === '/api/v1/sessions/bulk-status' && method === 'POST') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a BulkStatusUpdate
      const update = body as BulkStatusUpdate
      let changed = 0
      for (const entry of entries) {
        const inPeriod = entry.day >= update.from && entry.day <= update.to
        const ofProgram =
          !update.program_id || update.program_id === entry.program_id
        const missed = entry.status !== 'done' && entry.status !== 'partial'
        // Today can be skipped before it is over; without a reason it is still ahead.
        const isToday = entry.day === CALENDAR_TODAY
        const past = entry.status !== 'planned' || isToday
        if (inPeriod && ofProgram && missed && past) {
          set(
            entry.day,
            entry.program_id,
            update.status ?? (isToday ? 'planned' : 'missed'),
          )
          changed += 1
        }
      }
      return json(200, { changed })
    }
    if (path === '/api/v1/sessions' && method === 'POST') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a WorkoutStart
      const start = body as WorkoutStart
      if (!start.day) {
        return undefined
      }
      set(start.day, start.program_id, 'done')
      return json(201, {})
    }
    return undefined
  }
}
