import type {
  ProgramChange,
  ProgramCheck,
  ProgramDocument,
  ProgramExercise,
  ProgramResponse,
  ProgramRestore,
  ProgramStart,
  ProgramSummary,
} from '@/api/generated'
import { json, type FakeRoutes } from './fakeApi'
import { OLD_PROGRAM } from './oldFields'

function exercise(
  name: string,
  changes: Partial<ProgramExercise> = {},
): ProgramExercise {
  return {
    name,
    hint: '',
    description: '',
    per_side: false,
    rest_seconds: null,
    sets: [{ count: 1, reps: 10 }],
    ...changes,
  }
}

/** A small made-up program: two workouts in turn, the first with variants A and B and a
 * warm-up that does not count. */
export function demoDocument(
  changes: Partial<ProgramDocument> = {},
): ProgramDocument {
  const warmUp = {
    name: 'Warm-up',
    required: false,
    exercises: [exercise('Arm circles')],
  }
  return {
    format: 'lifebase.program',
    version: 2,
    name: 'Home basics',
    description: 'Made-up program for tests.',
    days_per_week: 3,
    total_workouts: 12,
    workouts: [
      {
        name: 'Upper body',
        variants: [
          {
            short: false,
            stages: [
              warmUp,
              {
                name: 'Main part',
                required: true,
                exercises: [
                  exercise('Push-ups', {
                    hint: 'Body in one straight line',
                    description: 'Hands under the shoulders.',
                    rest_seconds: 90,
                    sets: [{ count: 3, reps: 8 }],
                  }),
                  exercise('Plank', {
                    sets: [{ count: 2, duration_seconds: 30 }],
                  }),
                ],
              },
            ],
          },
          {
            short: false,
            stages: [
              warmUp,
              {
                name: 'Main part',
                required: true,
                exercises: [
                  exercise('Dumbbell row', {
                    per_side: true,
                    sets: [{ count: 3, reps: 10, weight_kg: 7.5 }],
                  }),
                ],
              },
            ],
          },
        ],
      },
      {
        name: 'Lower body',
        variants: [
          {
            short: false,
            stages: [
              {
                name: '',
                required: true,
                exercises: [
                  exercise('Squats', { sets: [{ count: 3, reps: 12 }] }),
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

/** A made-up routine of every day: three exercises, the first also the short version. */
export function demoRoutine(
  changes: Partial<ProgramDocument> = {},
): ProgramDocument {
  const circles = exercise('Neck circles')
  return {
    format: 'lifebase.program',
    version: 2,
    name: 'Morning routine',
    description: '',
    days_per_week: 7,
    total_workouts: null,
    workouts: [
      {
        name: 'Morning routine',
        variants: [
          {
            short: false,
            stages: [
              {
                name: '',
                required: true,
                exercises: [
                  circles,
                  exercise('Squats', { sets: [{ count: 1, reps: 12 }] }),
                  exercise('Plank', {
                    sets: [{ count: 1, duration_seconds: 30 }],
                  }),
                ],
              },
            ],
          },
          {
            short: true,
            stages: [{ name: '', required: true, exercises: [circles] }],
          },
        ],
      },
    ],
    ...changes,
  }
}

let nextId = 1

/** A program as `GET /programs/{id}` answers. */
export function demoProgram(
  changes: Partial<ProgramResponse> = {},
): ProgramResponse {
  const document = changes.document ?? demoDocument()
  const total = document.total_workouts ?? null
  return {
    ...OLD_PROGRAM,
    id: `00000000-0000-4000-9000-${String(nextId++).padStart(12, '0')}`,
    status: 'active',
    document,
    minutes: document.workouts.map(({ variants }) =>
      variants.map(({ short }) => (short ? 5 : 20)),
    ),
    weekdays: [1, 3, 5],
    start_date: '2026-03-02',
    version_from: '2026-03-02',
    archived_at: null,
    created_at: '2026-03-01T10:00:00Z',
    updated_at: '2026-03-01T10:00:00Z',
    progress: { done: 0, total, number: 1, over: false },
    coming: [],
    has_former_phases: false,
    streak: { current: 0, best: 0 },
    ...changes,
  }
}

function summary(program: ProgramResponse): ProgramSummary {
  return {
    id: program.id,
    kind: program.kind,
    name: program.document.name,
    status: program.status,
    workouts: program.document.workouts.length,
    weekdays: program.weekdays,
    start_date: program.start_date,
    archived_at: program.archived_at,
    created_at: program.created_at,
    position: null,
    progress: program.progress,
    streak: program.streak,
  }
}

export const REQUEST_TEXT = 'Ask me about my goals, then build a program.'
export const UPDATE_TEXT = 'Here is my program and its results.'

/** The content of a file that the fake server finds a mistake in. */
export const WRONG_PROGRAM = 'a program with a mistake'

/** An in-memory programs API, as `/api/v1/programs` answers. */
export function fakePrograms(
  initial: ProgramResponse[],
  check: Partial<ProgramCheck> = {},
): FakeRoutes {
  let programs = [...initial]
  return ({ method, path, body }) => {
    const url = new URL(path, 'http://site')
    const route = `${method} ${url.pathname.replace('/api/v1/programs', '')}`
    if (!url.pathname.startsWith('/api/v1/programs')) return undefined
    if (route === 'GET ') {
      const status = url.searchParams.get('status')
      const items = programs
        .filter((program) => status === null || program.status === status)
        .map(summary)
      return json(200, { items, total: items.length, limit: 100, offset: 0 })
    }
    if (route === 'POST ') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a ProgramStart
      const { document, weekdays, start_date } = body as ProgramStart
      const created = demoProgram({
        document: document ?? demoDocument(),
        weekdays,
        start_date: start_date ?? '2026-03-04',
      })
      programs = [created, ...programs]
      return json(201, created)
    }
    if (route === 'POST /check') {
      const found: ProgramCheck = {
        document: null,
        problem: null,
        data: null,
        near: null,
        line: null,
        mistakes: [],
        unknown_fields: [],
        converted: false,
        ...check,
      }
      return json(200, found)
    }
    if (route === 'GET /assistant-request') {
      return json(200, { text: REQUEST_TEXT, results: null })
    }
    const [, id, action = ''] = url.pathname
      .replace('/api/v1/programs', '')
      .split('/')
    const program = programs.find((item) => item.id === id)
    if (!program) {
      return json(404, { error: { code: 'program_not_found' } })
    }
    const replace = (changes: Partial<ProgramResponse>) => {
      const changed = { ...program, ...changes }
      programs = programs.map((item) => (item === program ? changed : item))
      return json(200, changed)
    }
    /** What a change of the program or its return from the archive sets. */
    const changed = (): Partial<ProgramResponse> => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: a ProgramChange or a ProgramRestore
      const change = body as ProgramChange & ProgramRestore
      return {
        document: change.document ?? program.document,
        weekdays: change.weekdays ?? program.weekdays,
        start_date: change.start_date ?? program.start_date,
        progress: change.starts_over
          ? { ...program.progress, done: 0, over: false }
          : program.progress,
      }
    }
    switch (`${method} ${action}`) {
      case 'GET ':
        return json(200, program)
      case 'PATCH ':
        return replace(changed())
      case 'DELETE ':
        programs = programs.filter((item) => item !== program)
        return new Response(null, { status: 204 })
      case 'GET assistant-request':
        return json(200, {
          text: UPDATE_TEXT,
          results: { workouts: program.progress.done, missed: 1, notes: 2 },
        })
      case 'GET former-definition':
        return json(200, { format: 'lifebase.program', version: 1 })
      case 'POST archive':
        return replace({
          status: 'archived',
          archived_at: '2026-04-01T10:00:00Z',
        })
      case 'POST restore':
        return replace({ ...changed(), status: 'active', archived_at: null })
      case 'POST keep':
        return new Response(null, { status: 204 })
      default:
        return undefined
    }
  }
}

/** The ready activities, as `/api/v1/program-samples` answers. */
export function fakeSamples(): FakeRoutes {
  return ({ method, path }) =>
    path === '/api/v1/program-samples' && method === 'GET'
      ? json(
          200,
          [
            demoDocument({ name: 'Sample at home' }),
            demoRoutine({ name: 'Sample stretching' }),
          ].map((document) => ({
            code: document.name,
            document,
            kind: 'program',
            name: document.name,
            description: document.description,
            workouts_per_week: null,
            weeks: null,
          })),
        )
      : undefined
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
