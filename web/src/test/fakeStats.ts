import type {
  ProgramStats,
  StatsPeriodPart,
  WorkoutStats,
} from '@/api/generated'
import { json, type FakeRoutes } from './fakeApi'

/** A made-up week of statistics. */
export function demoPart(
  changes: Partial<StatsPeriodPart> = {},
): StatsPeriodPart {
  return {
    first: '2026-02-23',
    last: '2026-03-01',
    scheduled: 3,
    done: 2,
    partial: 1,
    missed: 0,
    ...changes,
  }
}

/** A made-up program's statistics. */
export function demoProgramStats(
  changes: Partial<ProgramStats> = {},
): ProgramStats {
  return {
    program_id: '7d1c2a40-0000-4000-8000-000000000001',
    kind: 'program',
    status: 'active',
    name: 'Home strength',
    target_per_week: 3,
    parts: [demoPart(), demoPart({ first: '2026-03-02', last: '2026-03-04' })],
    scheduled: 6,
    done: 4,
    partial: 1,
    missed: {
      skipped_lazy: 0,
      skipped_sick: 1,
      skipped_busy: 0,
      rest: 0,
      none: 0,
    },
    completion: 0.6667,
    sets_done: 52,
    sets_total: 60,
    warmups_planned: 5,
    warmups_done: 4,
    streak: { current: 2, best: 5 },
    ...changes,
  }
}

/**
 * The workout statistics endpoint: answers every period with `programs` (or picks one
 * by `program_id`); weeks for a month or a quarter, months otherwise.
 */
export function fakeStats(programs: ProgramStats[]): FakeRoutes {
  return ({ path }) => {
    const url = new URL(path, 'http://site')
    if (url.pathname !== '/api/v1/stats/workouts') {
      return undefined
    }
    const period = url.searchParams.get('period') ?? 'quarter'
    const only = url.searchParams.get('program_id')
    const body: WorkoutStats = {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a known period
      period: period as WorkoutStats['period'],
      bucket: period === 'month' || period === 'quarter' ? 'week' : 'month',
      first: '2026-02-25',
      last: '2026-03-04',
      programs: only
        ? programs.filter((item) => item.program_id === only)
        : programs,
    }
    return json(200, body)
  }
}
