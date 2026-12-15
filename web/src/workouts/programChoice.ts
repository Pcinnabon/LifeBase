import {
  getProgramSample,
  startProgram,
  type ProgramDefinition,
  type ProgramResponse,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import type { Schedule } from './format'

/** What the member chose to train by: a sample, an uploaded file, a program from the
 * editor (built or changed there), or nothing yet. */
export type ProgramChoice =
  | { kind: 'sample'; code: string; name: string; workoutsPerWeek: number }
  | { kind: 'file'; fileName: string; definition: ProgramDefinition }
  | { kind: 'edited'; definition: ProgramDefinition }
  | { kind: 'none' }

/** Program files are small; a bigger file is surely something else. */
export const MAX_PROGRAM_FILE_BYTES = 1024 * 1024

/** How many workouts a week the chosen program has (0 for none). */
export function workoutsPerWeek(choice: ProgramChoice): number {
  if (choice.kind === 'sample') {
    return choice.workoutsPerWeek
  }
  return choice.kind === 'none' ? 0 : choice.definition.workouts_per_week
}

/** Evenly spread days for a program with this many workouts a week, to start from. */
export function suggestedWeekdays(perWeek: number): number[] {
  const spread: Record<number, number[]> = {
    1: [1],
    2: [2, 4],
    3: [1, 3, 5],
    4: [1, 2, 4, 5],
    5: [1, 2, 3, 4, 5],
    6: [1, 2, 3, 4, 5, 6],
    7: [1, 2, 3, 4, 5, 6, 7],
  }
  return spread[perWeek] ?? []
}

/** Today in an IANA time zone as an ISO date: the member's "today", as the API counts it. */
export function todayIn(timezone: string | null): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone ?? 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

/**
 * Reads an uploaded file as a program document. Only a quick look (JSON, the format
 * name, workouts a week): the API checks the whole document when the program starts.
 * Returns null when the file is clearly not a LifeBase program.
 */
export function parseProgramFile(text: string): ProgramDefinition | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (
    typeof data !== 'object' ||
    data === null ||
    !('format' in data) ||
    data.format !== 'lifebase.program' ||
    !('name' in data) ||
    typeof data.name !== 'string' ||
    !('workouts_per_week' in data) ||
    typeof data.workouts_per_week !== 'number' ||
    !Number.isInteger(data.workouts_per_week) ||
    data.workouts_per_week < 1 ||
    data.workouts_per_week > 7
  ) {
    return null
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the API validates the whole document on start
  return data as ProgramDefinition
}

/** Starts the chosen program on the chosen days. */
export async function startChosenProgram(
  choice: Exclude<ProgramChoice, { kind: 'none' }>,
  schedule: Schedule,
): Promise<ProgramResponse> {
  const definition =
    choice.kind === 'sample'
      ? await getProgramSample(choice.code)
      : choice.definition
  return startProgram({
    definition,
    weekdays: schedule.weekdays,
    start_date: schedule.startDate,
  })
}

/** True when the API turned an uploaded file down as not matching the program format. */
export function isRejectedFile(
  choice: ProgramChoice | null,
  error: unknown,
): boolean {
  return (
    choice?.kind === 'file' &&
    error instanceof ApiError &&
    error.code === 'validation_error'
  )
}
