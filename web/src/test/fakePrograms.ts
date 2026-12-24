import type {
  PracticeDefinition,
  ProgramDefinition,
  ProgramDocument,
  ProgramResponse,
  ProgramSummary,
} from '@/api/generated'
import { json, type FakeRoutes } from './fakeApi'

/** A small made-up practice: two items, the first also the short version. */
export function demoPracticeDefinition(
  changes: Partial<PracticeDefinition> = {},
): PracticeDefinition {
  const fold = { name: 'Forward fold', tip: '', dose: { duration_seconds: 45 } }
  return {
    format: 'lifebase.practice',
    version: 1,
    name: 'Sample stretching',
    description: 'Made-up practice for tests.',
    items: [fold, { name: 'Twist', tip: 'Slowly.', dose: { reps_min: 5 } }],
    short_items: [fold],
    ...changes,
  }
}

/** A practice as `GET /programs/{id}` answers. */
export function demoPracticeProgram(
  changes: Partial<ProgramResponse> = {},
): ProgramResponse {
  return demoProgram({
    kind: 'practice',
    definition: demoPracticeDefinition(),
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    position: null,
    ...changes,
  })
}

/** A small made-up program: two phases, two day types, two variants of the first. */
export function demoDefinition(
  changes: Partial<ProgramDefinition> = {},
): ProgramDefinition {
  return {
    format: 'lifebase.program',
    version: 1,
    name: 'Home basics',
    description: 'Made-up program for tests.',
    workouts_per_week: 3,
    phases: [
      { name: 'Learning', note: 'Learn the moves.', weeks: 2 },
      { name: 'Building', note: '', weeks: 4 },
    ],
    day_types: [
      {
        name: 'Day A',
        focus: 'push and core',
        warmup: [
          {
            name: 'Arm circles',
            tip: '',
            dose: { reps_min: 10, per_side: true, note: '' },
          },
        ],
        variants: [
          {
            name: 'Push-ups',
            warmup: [],
            exercises: [
              {
                name: 'Push-ups',
                tip: 'Body in one straight line.',
                loads: [
                  { sets: 2, reps_min: 6, reps_max: 8, note: 'from the knees' },
                  { sets: 3, reps_min: 8, reps_max: 12, rest_seconds: 75 },
                ],
              },
              {
                name: 'Plank',
                tip: '',
                loads: [
                  { sets: 2, duration_seconds: 20, note: '' },
                  { sets: 3, duration_seconds: 90, note: '' },
                ],
              },
            ],
          },
          {
            name: 'Rows',
            warmup: [
              {
                name: 'Wrist rolls',
                tip: '',
                dose: { reps_min: 10, note: '' },
              },
            ],
            exercises: [
              {
                name: 'Dumbbell row',
                tip: '',
                loads: [
                  { sets: 2, reps_min: 10, weight_kg: 5, per_side: true },
                  { sets: 3, reps_min: 10, weight_kg: 7.5, per_side: true },
                ],
              },
            ],
          },
        ],
      },
      {
        name: 'Day B',
        focus: '',
        warmup: [],
        variants: [
          {
            name: 'Legs',
            warmup: [],
            exercises: [
              {
                name: 'Squats',
                tip: '',
                loads: [
                  { sets: 2, reps_min: 10 },
                  { sets: 3, reps_min: 12 },
                ],
              },
            ],
          },
        ],
      },
    ],
    ...changes,
  }
}

/** A small made-up program in today's format. */
export function demoDocument(
  changes: Partial<ProgramDocument> = {},
): ProgramDocument {
  return {
    format: 'lifebase.program',
    version: 2,
    name: 'Home basics',
    description: 'Made-up program for tests.',
    days_per_week: 3,
    total_workouts: 12,
    workouts: [
      {
        name: 'Day A',
        variants: [
          {
            stages: [
              {
                exercises: [
                  { name: 'Push-ups', sets: [{ count: 3, reps: 8 }] },
                ],
              },
            ],
          },
        ],
      },
    ],
    ...changes,
  }
}

let nextId = 1

export function demoProgram(
  changes: Partial<ProgramResponse> = {},
): ProgramResponse {
  const id = `00000000-0000-4000-9000-${String(nextId++).padStart(12, '0')}`
  return {
    id,
    kind: 'program',
    status: 'active',
    document: demoDocument(),
    minutes: [[20]],
    definition: demoDefinition(),
    weekdays: [1, 3, 5],
    start_date: '2026-03-02',
    version_from: '2026-03-02',
    archived_at: null,
    created_at: '2026-03-01T10:00:00Z',
    updated_at: '2026-03-01T10:00:00Z',
    position: {
      completed_workouts: 0,
      sequence: 0,
      week: 1,
      workout_in_week: 1,
      phase_index: 0,
      phase_name: 'Learning',
    },
    progress: { done: 0, total: 12, number: 1, over: false },
    coming: [],
    has_former_phases: false,
    upcoming: [],
    streak: { current: 0, best: 0 },
    ...changes,
  }
}

function summary(program: ProgramResponse): ProgramSummary {
  return {
    id: program.id,
    kind: program.kind,
    name: program.definition.name,
    status: program.status,
    workouts: program.document.workouts.length,
    weekdays: program.weekdays,
    start_date: program.start_date,
    archived_at: program.archived_at,
    created_at: program.created_at,
    position: program.position,
    progress: program.progress,
    streak: program.streak,
  }
}

/** An in-memory programs API, as `/api/v1/programs` answers. */
export function fakePrograms(initial: ProgramResponse[]): FakeRoutes {
  let programs = [...initial]
  return ({ method, path, body }) => {
    const url = new URL(path, 'http://site')
    if (url.pathname === '/api/v1/programs' && method === 'GET') {
      const status = url.searchParams.get('status')
      const kind = url.searchParams.get('kind')
      const items = programs
        .filter((program) => status === null || program.status === status)
        .filter((program) => kind === null || program.kind === kind)
        .map(summary)
      return json(200, { items, total: items.length, limit: 100, offset: 0 })
    }
    if (url.pathname === '/api/v1/programs' && method === 'POST') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a ProgramStart
      const start = body as {
        definition: ProgramDefinition | PracticeDefinition
        weekdays: number[]
        start_date: string
      }
      const practice = start.definition.format === 'lifebase.practice'
      const created = demoProgram({
        ...(practice ? { kind: 'practice', position: null } : {}),
        definition: start.definition,
        weekdays: start.weekdays,
        start_date: start.start_date,
        created_at: '2026-04-01T10:00:00Z',
      })
      programs = [created, ...programs]
      return json(201, created)
    }
    const match = /^\/api\/v1\/programs\/([^/]+)(?:\/(\w+))?$/.exec(
      url.pathname,
    )
    const program = programs.find((item) => item.id === match?.[1])
    if (!match) {
      return undefined
    }
    if (!program) {
      return json(404, { error: { code: 'program_not_found' } })
    }
    const replace = (changes: Partial<ProgramResponse>) => {
      const changed = { ...program, ...changes }
      programs = programs.map((item) =>
        item.id === program.id ? changed : item,
      )
      return changed
    }
    const action = match[2]
    if (method === 'GET' && !action) {
      return json(200, program)
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: a ScheduleUpdate or ProgramRestore
    const schedule = (body ?? {}) as {
      weekdays?: number[]
      start_date?: string
    }
    const rescheduled = {
      ...(schedule.weekdays ? { weekdays: schedule.weekdays } : {}),
      ...(schedule.start_date ? { start_date: schedule.start_date } : {}),
    }
    if (method === 'PATCH' && !action) {
      return json(200, replace(rescheduled))
    }
    if (method === 'PUT' && action === 'definition') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a DefinitionReplace
      const edit = body as {
        definition: ProgramDefinition | PracticeDefinition
        weekdays?: number[]
      }
      return json(
        200,
        replace({
          definition: edit.definition,
          ...(edit.weekdays ? { weekdays: edit.weekdays } : {}),
        }),
      )
    }
    if (method === 'POST' && action === 'archive') {
      return json(
        200,
        replace({ status: 'archived', archived_at: '2026-04-01T10:00:00Z' }),
      )
    }
    if (method === 'POST' && action === 'restore') {
      return json(
        200,
        replace({ ...rescheduled, status: 'active', archived_at: null }),
      )
    }
    if (method === 'DELETE' && !action) {
      programs = programs.filter((item) => item.id !== program.id)
      return new Response(null, { status: 204 })
    }
    return undefined
  }
}

/** Sample programs and body weights, as `/api/v1/program-samples` and `/body-weights` answer. */
export function fakeSamplesAndWeights(): FakeRoutes {
  const sample = demoDefinition({ name: 'Sample at home' })
  return ({ method, path }) => {
    if (path === '/api/v1/program-samples' && method === 'GET') {
      return json(200, [
        {
          code: 'home',
          document: demoDocument({ name: sample.name }),
          kind: 'program',
          name: sample.name,
          description: sample.description,
          workouts_per_week: sample.workouts_per_week,
          weeks: 6,
        },
        {
          code: 'stretching',
          document: demoDocument({ name: 'Sample stretching' }),
          kind: 'practice',
          name: 'Sample stretching',
          description: '',
          workouts_per_week: null,
          weeks: null,
        },
      ])
    }
    if (path === '/api/v1/program-samples/home' && method === 'GET') {
      return json(200, sample)
    }
    if (path === '/api/v1/program-samples/stretching' && method === 'GET') {
      return json(200, demoPracticeDefinition())
    }
    const weight = /^\/api\/v1\/body-weights\/([\d-]+)$/.exec(path)
    if (weight && method === 'PUT') {
      return json(200, { date: weight[1], weight_kg: 72.5 })
    }
    return undefined
  }
}

/** Answers from the first of several fake backends that knows the request. */
export function combine(...routes: FakeRoutes[]): FakeRoutes {
  return (call) => {
    for (const route of routes) {
      const response = route(call)
      if (response) {
        return response
      }
    }
    return undefined
  }
}
