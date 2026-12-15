import {
  getProgramSample,
  startProgram,
  type PracticeDefinition,
  type ProgramResponse,
} from '@/api/generated'
import type { Schedule } from './format'

/** What the member chose to do: a sample, an uploaded file, or their own checklist
 * (null while the editor's checklist is not complete). */
export type PracticeChoice =
  | { kind: 'sample'; code: string; name: string }
  | { kind: 'file'; fileName: string; definition: PracticeDefinition }
  | { kind: 'editor'; definition: PracticeDefinition | null }

/** A practice can start: the editor's checklist is complete. */
export function practiceReady(choice: PracticeChoice | null): boolean {
  return (
    choice !== null && (choice.kind !== 'editor' || choice.definition !== null)
  )
}

/**
 * Reads an uploaded file as a practice document. Only a quick look (JSON, the format
 * name, a list of items): the API checks the whole document when the practice starts.
 * Returns null when the file is clearly not a LifeBase practice.
 */
export function parsePracticeFile(text: string): PracticeDefinition | null {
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
    data.format !== 'lifebase.practice' ||
    !('name' in data) ||
    typeof data.name !== 'string' ||
    !('items' in data) ||
    !Array.isArray(data.items)
  ) {
    return null
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the API validates the whole document on start
  return data as PracticeDefinition
}

/** Starts the chosen practice on the chosen days. */
export async function startChosenPractice(
  choice: PracticeChoice,
  schedule: Schedule,
): Promise<ProgramResponse> {
  const definition =
    choice.kind === 'sample'
      ? await getProgramSample(choice.code)
      : choice.definition
  if (definition === null) {
    throw new Error('The checklist is not complete')
  }
  return startProgram({
    definition,
    weekdays: schedule.weekdays,
    start_date: schedule.startDate,
  })
}

/** One item as the editor holds it: numbers as typed. */
export interface DraftItem {
  name: string
  reps: string
  seconds: string
  perSide: boolean
  tip: string
  short: boolean
}

/** The editor's checklist as typed. */
export interface PracticeDraft {
  name: string
  items: DraftItem[]
}

export const EMPTY_ITEM: DraftItem = {
  name: '',
  reps: '',
  seconds: '',
  perSide: false,
  tip: '',
  short: false,
}

/** As many items as the API takes in a practice. */
export const MAX_ITEMS = 40

/** A whole number from 1 to `max` as typed, or undefined for an empty field; null when
 * the field holds something else. */
function count(text: string, max: number): number | undefined | null {
  const value = text.trim()
  if (value === '') {
    return undefined
  }
  const number = Number(value)
  return Number.isInteger(number) && number >= 1 && number <= max
    ? number
    : null
}

/** The practice document the editor's checklist makes, or null while an item lacks a
 * name or an amount (times or seconds). Items marked for the short version make it. */
export function draftDefinition(
  draft: PracticeDraft,
): PracticeDefinition | null {
  const name = draft.name.trim()
  if (name === '' || draft.items.length === 0) {
    return null
  }
  const items = []
  for (const item of draft.items) {
    const reps = count(item.reps, 1000)
    const seconds = count(item.seconds, 7200)
    if (
      item.name.trim() === '' ||
      reps === null ||
      seconds === null ||
      (reps === undefined && seconds === undefined)
    ) {
      return null
    }
    items.push({
      short: item.short,
      value: {
        name: item.name.trim(),
        tip: item.tip.trim(),
        dose: {
          reps_min: reps ?? null,
          duration_seconds: seconds ?? null,
          per_side: item.perSide,
          note: '',
        },
      },
    })
  }
  return {
    format: 'lifebase.practice',
    version: 1,
    name,
    description: '',
    items: items.map((item) => item.value),
    short_items: items.filter((item) => item.short).map((item) => item.value),
  }
}
