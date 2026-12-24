import type { ProgramStats, StatsTotal, WorkoutStats } from '@/api/generated'
import { json, type FakeRoutes } from './fakeApi'

/** A made-up program's statistics. */
export function demoProgramStats(
  changes: Partial<ProgramStats> = {},
): ProgramStats {
  return {
    // Fields of the old pages.
    kind: 'program',
    parts: [],
    warmups_planned: 0,
    warmups_done: 0,
    program_id: '7d1c2a40-0000-4000-8000-000000000001',
    status: 'active',
    name: 'Home strength',
    target_per_week: 3,
    scheduled: 6,
    done: 4,
    partial: 1,
    missed: { skipped_unable: 1, skipped_unwilling: 0, none: 0 },
    completion: 0.8,
    sets_done: 52,
    sets_total: 60,
    streak: { current: 2, best: 5 },
    ...changes,
  }
}

/** The programs taken together, three parts of the period. */
function totalOf(
  programs: ProgramStats[],
  bucket: StatsTotal['bucket'],
): StatsTotal {
  const sum = (pick: (program: ProgramStats) => number | undefined) =>
    programs.reduce((all, program) => all + (pick(program) ?? 0), 0)
  const done = sum((item) => item.done)
  const partial = sum((item) => item.partial)
  const unwilling = sum((item) => item.missed.skipped_unwilling)
  const none = sum((item) => item.missed.none)
  const all = done + partial + unwilling + none
  const days =
    bucket === 'day'
      ? ['2026-03-02', '2026-03-03', '2026-03-04']
      : ['2026-01-01', '2026-02-01', '2026-03-01']
  return {
    bucket,
    parts: days.map((day, index) => ({
      first: day,
      last: day,
      done: index === 2 ? done : 0,
    })),
    done,
    partial,
    missed: {
      skipped_unable: sum((item) => item.missed.skipped_unable),
      skipped_unwilling: unwilling,
      none,
    },
    completion: all ? done / all : null,
    sets_done: sum((item) => item.sets_done),
    sets_total: sum((item) => item.sets_total),
  }
}

/**
 * The workout statistics endpoint: answers every period with `programs` (or picks one by
 * `program_id`); days for a month, months otherwise.
 */
export function fakeStats(programs: ProgramStats[]): FakeRoutes {
  return ({ path }) => {
    const url = new URL(path, 'http://site')
    if (url.pathname !== '/api/v1/stats/workouts') {
      return undefined
    }
    const period = url.searchParams.get('period') ?? 'quarter'
    const only = url.searchParams.get('program_id')
    const chosen = only
      ? programs.filter((item) => item.program_id === only)
      : programs
    const body: WorkoutStats = {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a known period
      period: period as WorkoutStats['period'],
      bucket: 'month',
      first: '2026-02-25',
      last: '2026-03-04',
      total: totalOf(chosen, period === 'month' ? 'day' : 'month'),
      programs: chosen,
    }
    return json(200, body)
  }
}
