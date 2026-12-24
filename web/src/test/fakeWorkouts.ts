import type {
  PlanSet,
  PlanStage,
  ProgramDocument,
  TodayProgram,
  WorkoutPlan,
  WorkoutSessionResponse,
  WorkoutSetsUpdate,
  WorkoutStart,
  WorkoutUpdate,
} from '@/api/generated'
import { json, type FakeRoutes } from './fakeApi'
import { demoDocument, demoRoutine } from './fakePrograms'
import { OLD_SESSION, OLD_TODAY } from './oldFields'

export const TODAY = '2026-03-04'

/** One workout of a program as the API plans it: its sets are written out one by one. */
export function planOf(
  document: ProgramDocument,
  workoutIndex = 0,
  variantIndex = 0,
): WorkoutPlan {
  const { name, variants } = document.workouts[workoutIndex]
  const { short = false, stages } = variants[variantIndex]
  const total = document.total_workouts ?? null
  const inTurn = variants.filter((variant) => !variant.short).length > 1
  return {
    sequence: workoutIndex,
    number: workoutIndex + 1,
    total,
    workout_index: workoutIndex,
    workout_name: name,
    variant_index: variantIndex,
    letter_index: inTurn && !short ? variantIndex : null,
    short,
    minutes: short ? 5 : 20,
    stages: stages.map((stage): PlanStage => ({
      name: stage.name ?? '',
      required: stage.required ?? true,
      exercises: stage.exercises.map((exercise) => ({
        name: exercise.name,
        hint: exercise.hint ?? '',
        description: exercise.description ?? '',
        per_side: exercise.per_side ?? false,
        rest_seconds: exercise.rest_seconds ?? null,
        sets: exercise.sets.flatMap((sets) =>
          Array.from({ length: sets.count ?? 1 }, (): PlanSet => ({
            reps: sets.reps ?? null,
            reps_max: sets.reps_max ?? null,
            duration_seconds: sets.duration_seconds ?? null,
            to_failure: sets.to_failure ?? false,
            weight_kg: sets.weight_kg ?? null,
            note: sets.note ?? '',
          })),
        ),
      })),
    })),
  }
}

/** Everything that can be started: the workout in turn first, short versions last. */
function choicesOf(document: ProgramDocument): WorkoutPlan[] {
  return document.workouts
    .flatMap(({ variants }, workout) =>
      variants.map((_, variant) => planOf(document, workout, variant)),
    )
    .toSorted((a, b) => Number(a.short) - Number(b.short))
}

/** A program on the member's today: the made-up program of demoDocument. */
export function demoToday(
  changes: Partial<TodayProgram> = {},
  document: ProgramDocument = demoDocument(),
): TodayProgram {
  const total = document.total_workouts ?? null
  return {
    ...OLD_TODAY,
    program_id: '00000000-0000-4000-9000-000000000001',
    name: document.name,
    weekdays: [1, 3, 5],
    scheduled: true,
    session: null,
    choices: choicesOf(document),
    next_date: '2026-03-06',
    progress: { done: 0, total, number: 1, over: false },
    break_days: null,
    streak: { current: 0, best: 0 },
    ...changes,
  }
}

/** A routine of every day with a short version. */
export function demoRoutineToday(
  changes: Partial<TodayProgram> = {},
): TodayProgram {
  return demoToday(
    {
      program_id: '00000000-0000-4000-9000-000000000099',
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      next_date: '2026-03-05',
      ...changes,
    },
    demoRoutine(),
  )
}

/** A workout that has just been started. */
export function newSession(
  id: string,
  { program_id, name, choices }: TodayProgram,
  plan: WorkoutPlan = choices[0],
  changes: Partial<WorkoutSessionResponse> = {},
): WorkoutSessionResponse {
  return counted({
    ...OLD_SESSION,
    id,
    program_id,
    program_name: name,
    date: TODAY,
    workout: plan,
    marks: marksOf(plan),
    done_sets: 0,
    total_sets: 0,
    status: null,
    open: true,
    reopenable: false,
    note: '',
    finished_at: null,
    created_at: '2026-03-04T10:00:00Z',
    updated_at: '2026-03-04T10:00:00Z',
    ...changes,
  })
}

function marksOf({ stages }: WorkoutPlan): WorkoutSessionResponse['marks'] {
  return stages.flatMap(({ exercises }, stage) =>
    exercises.flatMap(({ sets }, exercise) =>
      sets.map((_, set) => ({ stage, exercise, set, done: false })),
    ),
  )
}

/** With the sets of the required stages counted, as the API does. */
export function counted(
  session: WorkoutSessionResponse,
): WorkoutSessionResponse {
  const required = session.marks.filter(
    ({ stage }) => session.workout.stages[stage].required,
  )
  return {
    ...session,
    done_sets: required.filter(({ done }) => done).length,
    total_sets: required.length,
  }
}

/** The same workout with every set done and finished. */
export function finishedSession(
  session: WorkoutSessionResponse,
  changes: Partial<WorkoutSessionResponse> = {},
): WorkoutSessionResponse {
  return counted({
    ...session,
    marks: session.marks.map((mark) => ({ ...mark, done: true })),
    open: false,
    reopenable: true,
    status: 'done',
    finished_at: '2026-03-04T11:00:00Z',
    ...changes,
  })
}

/** An in-memory day and log, as `/api/v1/workouts/today` and `/sessions` answer. */
export function fakeWorkouts(
  initial: TodayProgram[],
  log: WorkoutSessionResponse[] = [],
): FakeRoutes {
  let today = [...initial]
  const sessions = new Map(log.map((session) => [session.id, session]))
  for (const { session } of initial) {
    if (session) sessions.set(session.id, session)
  }
  const save = (changed: WorkoutSessionResponse) => {
    const session = counted(changed)
    sessions.set(session.id, session)
    if (session.date === TODAY) {
      today = today.map((item) =>
        item.program_id === session.program_id ? { ...item, session } : item,
      )
    }
    return session
  }
  return ({ method, path, body }) => {
    if (path === '/api/v1/workouts/today' && method === 'GET') {
      return json(200, { date: TODAY, programs: today })
    }
    if (path === '/api/v1/sessions' && method === 'POST') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a WorkoutStart
      const start = body as WorkoutStart
      if (start.day && start.day !== TODAY) return undefined
      const item = today.find((entry) => entry.program_id === start.program_id)
      if (!item) {
        return json(404, { error: { code: 'program_not_found' } })
      }
      const plan = item.choices.find(
        ({ workout_index, variant_index }) =>
          workout_index === start.workout_index &&
          variant_index === start.variant_index,
      )
      return json(201, save(newSession(start.id, item, plan)))
    }
    const match = /^\/api\/v1\/sessions\/([^/]+)(\/sets)?$/.exec(path)
    if (!match || match[1] === 'bulk-status') return undefined
    const session = sessions.get(match[1])
    if (!session) {
      return json(404, { error: { code: 'workout_not_found' } })
    }
    if (method === 'GET') return json(200, session)
    if (method === 'PUT') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a WorkoutSetsUpdate
      const { sets } = body as WorkoutSetsUpdate
      const marks = session.marks.map((mark) => {
        const sent = sets.find(
          ({ stage, exercise, set }) =>
            stage === mark.stage &&
            exercise === mark.exercise &&
            set === mark.set,
        )
        return sent ? { ...mark, done: sent.done } : mark
      })
      return json(200, save({ ...session, marks }))
    }
    if (method === 'PATCH') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a WorkoutUpdate
      const { note, finished, variant_index } = body as WorkoutUpdate
      let next = { ...session, note: note ?? session.note }
      if (variant_index != null) {
        const plan = today
          .find((item) => item.program_id === session.program_id)
          ?.choices.find(
            (item) =>
              item.workout_index === session.workout.workout_index &&
              item.variant_index === variant_index,
          )
        if (plan) next = { ...next, workout: plan, marks: marksOf(plan) }
      }
      if (finished === true) {
        const { done_sets: done, total_sets: total } = next
        next = {
          ...next,
          open: false,
          reopenable: true,
          status: done * 10 >= total * 7 ? 'done' : 'partial',
          finished_at: '2026-03-04T11:00:00Z',
        }
      }
      if (finished === false) {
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
        item.session?.id === session.id ? { ...item, session: null } : item,
      )
      return new Response(null, { status: 204 })
    }
    return undefined
  }
}
