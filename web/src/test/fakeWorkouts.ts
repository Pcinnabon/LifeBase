import type {
  PlannedWorkout,
  WorkoutSetsUpdate,
  TodayProgram,
  WorkoutPlan,
  WorkoutSessionResponse,
} from '@/api/generated'
import { json, type FakeRoutes } from './fakeApi'

export const TODAY = '2026-03-04'

/** A made-up planned workout: two exercises, five sets, a warmup item. */
export function demoPlanned(
  changes: Partial<PlannedWorkout> = {},
): PlannedWorkout {
  return {
    sequence: 0,
    week: 1,
    workout_in_week: 1,
    phase_index: 0,
    phase_name: 'Learning',
    day_type_index: 0,
    day_type_name: 'Day A',
    variant_index: 0,
    variant_name: 'Push-ups',
    phase_note: '',
    focus: 'push and core',
    warmup: [
      {
        name: 'Arm circles',
        tip: '',
        dose: { reps_min: 10, per_side: true, note: '' },
      },
    ],
    exercises: [
      {
        name: 'Push-ups',
        tip: '',
        load: { sets: 3, reps_min: 8, reps_max: 12, note: '' },
      },
      {
        name: 'Plank',
        tip: '',
        load: { sets: 2, duration_seconds: 30, note: '' },
      },
    ],
    ...changes,
  }
}

export function demoToday(changes: Partial<TodayProgram> = {}): TodayProgram {
  return {
    program_id: '00000000-0000-4000-9000-000000000001',
    kind: 'program',
    name: 'Home basics',
    weekdays: [1, 3, 5],
    scheduled: true,
    session: null,
    choices: [
      demoPlan(changes.next_workout),
      ...(changes.short_workout ? [demoPlan(changes.short_workout)] : []),
    ],
    next_workout: demoPlanned(),
    next_date: '2026-03-06',
    progress: { done: 0, total: 12, number: 1, over: false },
    break_days: null,
    has_short_version: false,
    short_workout: null,
    streak: { current: 0, best: 0 },
    ...changes,
  }
}

/** The same workout in today's format of programs: the warm-up and the main part. */
export function demoPlan(planned: PlannedWorkout = demoPlanned()): WorkoutPlan {
  const main = planned.exercises.map(({ name, load }) => ({
    name,
    hint: '',
    description: '',
    per_side: load.per_side ?? false,
    rest_seconds: load.rest_seconds ?? null,
    sets: Array.from({ length: load.sets }, () => ({
      count: 1,
      reps: load.reps_min ?? null,
      reps_max: load.reps_max ?? null,
      duration_seconds: load.duration_seconds ?? null,
      to_failure: false,
      weight_kg: load.weight_kg ?? null,
      note: '',
    })),
  }))
  return {
    sequence: planned.sequence,
    number: planned.sequence + 1,
    total: 12,
    workout_index: planned.day_type_index,
    workout_name: planned.day_type_name,
    variant_index: planned.variant_index,
    letter_index: null,
    short: planned.variant_name === 'short',
    minutes: 20,
    stages: [{ name: '', required: true, exercises: main }],
  }
}

/** A practice for today: three items, the last one timed, and a short version. */
export function demoPractice(
  changes: Partial<TodayProgram> = {},
): TodayProgram {
  const item = (
    name: string,
    dose: Partial<PlannedWorkout['exercises'][0]['load']>,
  ) => ({
    name,
    tip: '',
    load: { sets: 1, rest_seconds: 0, note: '', ...dose },
  })
  const full = demoPlanned({
    day_type_name: 'Morning routine',
    variant_name: 'full',
    variant_index: 0,
    warmup: [],
    exercises: [
      item('Arm circles', { reps_min: 10 }),
      item('Squats', { reps_min: 12 }),
      item('Plank', { duration_seconds: 30 }),
    ],
  })
  return demoToday({
    program_id: '00000000-0000-4000-9000-000000000099',
    kind: 'practice',
    name: 'Morning routine',
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    has_short_version: true,
    next_workout: full,
    short_workout: shortVersion(full),
    ...changes,
  })
}

/** A practice's short version in the test double: its first item. */
function shortVersion(planned: PlannedWorkout): PlannedWorkout {
  return {
    ...planned,
    variant_index: 1,
    variant_name: 'short',
    exercises: planned.exercises.slice(0, 1),
  }
}

/** A started workout. */
export function newSession(
  id: string,
  programId: string,
  planned: PlannedWorkout,
  kind: TodayProgram['kind'] = 'program',
): WorkoutSessionResponse {
  return {
    id,
    program_id: programId,
    program_name: 'Home basics',
    kind,
    date: TODAY,
    workout: demoPlan(planned),
    marks: [],
    planned,
    warmup_done: [],
    sets: planned.exercises.flatMap((exercise, index) =>
      Array.from({ length: exercise.load.sets }, (_, set) => ({
        exercise: index,
        set,
        done: false,
      })),
    ),
    done_sets: 0,
    total_sets: planned.exercises.reduce(
      (sum, exercise) => sum + exercise.load.sets,
      0,
    ),
    status: null,
    open: true,
    reopenable: false,
    note: '',
    finished_at: null,
    created_at: '2026-03-04T10:00:00Z',
    updated_at: '2026-03-04T10:00:00Z',
  }
}

/** An in-memory day and log, as `/api/v1/workouts/today` and `/sessions` answer. */
export function fakeWorkouts(initial: TodayProgram[]): FakeRoutes {
  let today = [...initial]
  const sessions = new Map<string, WorkoutSessionResponse>()
  for (const item of initial) {
    if (item.session) {
      sessions.set(item.session.id, item.session)
    }
  }
  const save = (session: WorkoutSessionResponse) => {
    const done = session.sets.filter((item) => item.done).length
    const next = { ...session, done_sets: done }
    sessions.set(next.id, next)
    today = today.map((item) =>
      item.program_id === next.program_id ? { ...item, session: next } : item,
    )
    return next
  }
  return ({ method, path, body }) => {
    if (path === '/api/v1/workouts/today' && method === 'GET') {
      return json(200, { date: TODAY, programs: today })
    }
    if (path === '/api/v1/sessions' && method === 'POST') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a WorkoutStart
      const start = body as { id: string; program_id: string; version?: string }
      const item = today.find((entry) => entry.program_id === start.program_id)
      if (!item) {
        return json(404, { error: { code: 'program_not_found' } })
      }
      const planned =
        start.version === 'short'
          ? shortVersion(item.next_workout)
          : item.next_workout
      return json(
        201,
        save(newSession(start.id, start.program_id, planned, item.kind)),
      )
    }
    const match = /^\/api\/v1\/sessions\/([^/]+)(\/sets)?$/.exec(path)
    const session = match ? sessions.get(match[1]) : undefined
    if (!match) {
      return undefined
    }
    if (!session) {
      return json(404, { error: { code: 'workout_not_found' } })
    }
    if (method === 'GET' && !match[2]) {
      return json(200, session)
    }
    if (method === 'PUT' && match[2]) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a WorkoutSetsUpdate
      const update = body as WorkoutSetsUpdate
      const marks = update.sets
      const sets = session.sets.map((item) => {
        const mark = marks.find(
          (entry) => entry.exercise === item.exercise && entry.set === item.set,
        )
        return mark ? { ...item, done: mark.done } : item
      })
      return json(200, save({ ...session, sets }))
    }
    if (method === 'PATCH') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a WorkoutUpdate
      const update = body as { warmup_done?: number[]; finished?: boolean }
      let next = { ...session }
      if (update.warmup_done) {
        next.warmup_done = update.warmup_done
      }
      if (update.finished === true) {
        const counted =
          next.sets.filter((item) => item.done).length * 10 >=
          next.sets.length * 7
        next = {
          ...next,
          open: false,
          reopenable: true,
          status: counted ? 'done' : 'partial',
          finished_at: '2026-03-04T11:00:00Z',
        }
      }
      if (update.finished === false) {
        next = {
          ...next,
          open: true,
          reopenable: false,
          status: null,
          finished_at: null,
        }
      }
      return json(200, save(next))
    }
    if (method === 'DELETE') {
      sessions.delete(session.id)
      today = today.map((item) =>
        item.program_id === session.program_id
          ? { ...item, session: null }
          : item,
      )
      return new Response(null, { status: 204 })
    }
    return undefined
  }
}
