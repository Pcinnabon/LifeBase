/**
 * The program editor's model: the program document as the member types it (numbers as
 * text), turned into a `lifebase.program` document with the same rules as the API
 * (docs/program-format.md). The API still checks the whole document; these checks only
 * show problems next to their fields before anything is sent.
 */
import type { Dose, Load, ProgramDefinition, WarmupItem } from '@/api/generated'

export interface DoseDraft {
  repsMin: string
  repsMax: string
  seconds: string
  weight: string
  perSide: boolean
  note: string
}

export interface LoadDraft extends DoseDraft {
  sets: string
  rest: string
}

export interface WarmupDraft {
  name: string
  tip: string
  dose: DoseDraft
}

export interface ExerciseDraft {
  name: string
  tip: string
  /** One per phase, in the order of the phases. */
  loads: LoadDraft[]
}

export interface VariantDraft {
  name: string
  warmup: WarmupDraft[]
  exercises: ExerciseDraft[]
}

export interface DayTypeDraft {
  name: string
  focus: string
  warmup: WarmupDraft[]
  variants: VariantDraft[]
}

export interface PhaseDraft {
  name: string
  note: string
  weeks: string
}

export interface ProgramDraft {
  name: string
  description: string
  workoutsPerWeek: string
  phases: PhaseDraft[]
  dayTypes: DayTypeDraft[]
}

/** The API's limits (docs/program-format.md). */
export const LIMITS = {
  phases: 12,
  totalWeeks: 104,
  dayTypes: 7,
  variants: 10,
  exercises: 30,
  warmup: 30,
} as const

/** What is wrong with a value. `invalid` covers what only the API found. */
export type Problem =
  | 'required'
  | 'number'
  | 'amount'
  | 'repsOrder'
  | 'noExercises'
  | 'tooManyWeeks'
  | 'noItems'
  | 'invalid'

/** A problem at a place in the document, written as the API's field path
 * (`day_types.0.variants.1.exercises.2.loads.0.reps_min`). */
export interface Issue {
  path: string
  problem: Problem
}

export const EMPTY_DOSE: DoseDraft = {
  repsMin: '',
  repsMax: '',
  seconds: '',
  weight: '',
  perSide: false,
  note: '',
}

export function emptyLoad(): LoadDraft {
  return { ...EMPTY_DOSE, sets: '3', rest: '' }
}

export function emptyWarmup(): WarmupDraft {
  return { name: '', tip: '', dose: { ...EMPTY_DOSE } }
}

export function emptyExercise(phases: number): ExerciseDraft {
  return {
    name: '',
    tip: '',
    loads: Array.from({ length: phases }, emptyLoad),
  }
}

/** Default names, in the member's language: they are the member's own text afterwards. */
export interface DefaultNames {
  phase: (number: number) => string
  dayType: (number: number) => string
  variant: (number: number) => string
}

export function emptyVariant(
  names: DefaultNames,
  number: number,
): VariantDraft {
  return { name: names.variant(number), warmup: [], exercises: [] }
}

export function emptyDayType(
  names: DefaultNames,
  number: number,
): DayTypeDraft {
  return {
    name: names.dayType(number),
    focus: '',
    warmup: [],
    variants: [emptyVariant(names, 1)],
  }
}

export function emptyPhase(names: DefaultNames, number: number): PhaseDraft {
  return { name: names.phase(number), note: '', weeks: '4' }
}

/** A new program to build from scratch: one phase and one day type to fill in. */
export function emptyProgram(names: DefaultNames): ProgramDraft {
  return {
    name: '',
    description: '',
    workoutsPerWeek: '3',
    phases: [emptyPhase(names, 1)],
    dayTypes: [emptyDayType(names, 1)],
  }
}

// From a document. The document may come from an uploaded file that had only a quick
// look, so every value is read defensively.

export function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- checked to be a plain object just above
      (value as Record<string, unknown>)
    : {}
}

export function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

export function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function numberText(value: unknown): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? String(value)
    : ''
}

export function doseDraft(value: unknown): DoseDraft {
  const dose = record(value)
  return {
    repsMin: numberText(dose.reps_min),
    repsMax: numberText(dose.reps_max),
    seconds: numberText(dose.duration_seconds),
    weight: numberText(dose.weight_kg),
    perSide: dose.per_side === true,
    note: text(dose.note),
  }
}

/** A warmup item (or a practice item) as the editor holds it. */
export function warmupDraft(value: unknown): WarmupDraft {
  const item = record(value)
  return {
    name: text(item.name),
    tip: text(item.tip),
    dose: doseDraft(item.dose),
  }
}

/** The editor's form of a program document (a sample, a file or a running program). */
export function draftFromDefinition(definition: unknown): ProgramDraft {
  const program = record(definition)
  const phases = list(program.phases).map((value) => {
    const phase = record(value)
    return {
      name: text(phase.name),
      note: text(phase.note),
      weeks: numberText(phase.weeks),
    }
  })
  return {
    name: text(program.name),
    description: text(program.description),
    workoutsPerWeek: numberText(program.workouts_per_week),
    phases,
    dayTypes: list(program.day_types).map((dayTypeValue) => {
      const dayType = record(dayTypeValue)
      return {
        name: text(dayType.name),
        focus: text(dayType.focus),
        warmup: list(dayType.warmup).map(warmupDraft),
        variants: list(dayType.variants).map((variantValue) => {
          const variant = record(variantValue)
          return {
            name: text(variant.name),
            warmup: list(variant.warmup).map(warmupDraft),
            exercises: list(variant.exercises).map((exerciseValue) => {
              const exercise = record(exerciseValue)
              const loads = list(exercise.loads).map((loadValue) => {
                const load = record(loadValue)
                return {
                  ...doseDraft(load),
                  sets: numberText(load.sets),
                  rest: numberText(load.rest_seconds),
                }
              })
              // Exactly one load per phase, so the editor can show every phase.
              return {
                name: text(exercise.name),
                tip: text(exercise.tip),
                loads: phases.map((_, index) => loads[index] ?? emptyLoad()),
              }
            }),
          }
        }),
      }
    }),
  }
}

// To a document, with the problems found on the way.

/** A whole number from `min` to `max` as typed; undefined for an empty field, null for
 * anything else. */
export function wholeNumber(
  value: string,
  min: number,
  max: number,
): number | undefined | null {
  const trimmed = value.trim()
  if (trimmed === '') {
    return undefined
  }
  const number = Number(trimmed)
  return Number.isInteger(number) && number >= min && number <= max
    ? number
    : null
}

/** A weight in kg as typed (a comma works as the decimal point). */
export function decimalNumber(
  value: string,
  max: number,
): number | undefined | null {
  const trimmed = value.trim().replace(',', '.')
  if (trimmed === '') {
    return undefined
  }
  const number = Number(trimmed)
  return Number.isFinite(number) && number >= 0 && number <= max ? number : null
}

/** Gathers the problems found while a draft becomes a document. */
export class Collector {
  readonly issues: Issue[] = []

  add(path: string, problem: Problem): void {
    this.issues.push({ path, problem })
  }

  /** Trimmed text; a required empty one is a problem. */
  text(path: string, value: string, required = false): string {
    const trimmed = value.trim()
    if (required && trimmed === '') {
      this.add(path, 'required')
    }
    return trimmed
  }

  /** An optional whole number; a wrong one is a problem. */
  optional(path: string, value: string, min: number, max: number) {
    const number = wholeNumber(value, min, max)
    if (number === null) {
      this.add(path, 'number')
      return undefined
    }
    return number
  }

  /** A required whole number. */
  required(path: string, value: string, min: number, max: number): number {
    const number = wholeNumber(value, min, max)
    if (number === null || number === undefined) {
      this.add(path, 'number')
      return min
    }
    return number
  }
}

function collectDose(c: Collector, path: string, draft: DoseDraft): Dose {
  const repsMin = c.optional(`${path}.reps_min`, draft.repsMin, 1, 1000)
  const repsMax = c.optional(`${path}.reps_max`, draft.repsMax, 1, 1000)
  const seconds = c.optional(`${path}.duration_seconds`, draft.seconds, 1, 7200)
  const weight = decimalNumber(draft.weight, 1000)
  if (weight === null) {
    c.add(`${path}.weight_kg`, 'number')
  }
  const note = c.text(`${path}.note`, draft.note)
  if (repsMax !== undefined && repsMin === undefined) {
    c.add(`${path}.reps_min`, 'repsOrder')
  } else if (
    repsMax !== undefined &&
    repsMin !== undefined &&
    repsMax < repsMin
  ) {
    c.add(`${path}.reps_max`, 'repsOrder')
  }
  const wrongNumber = c.issues.some(
    (issue) => issue.path.startsWith(`${path}.`) && issue.problem === 'number',
  )
  if (
    !wrongNumber &&
    repsMin === undefined &&
    repsMax === undefined &&
    seconds === undefined &&
    note === ''
  ) {
    c.add(path, 'amount')
  }
  return {
    reps_min: repsMin ?? null,
    reps_max: repsMax ?? null,
    duration_seconds: seconds ?? null,
    weight_kg: weight ?? null,
    per_side: draft.perSide,
    note,
  }
}

function collectLoad(c: Collector, path: string, draft: LoadDraft): Load {
  const sets = c.required(`${path}.sets`, draft.sets, 1, 20)
  const dose = collectDose(c, path, draft)
  const rest = c.optional(`${path}.rest_seconds`, draft.rest, 0, 1800)
  return { ...dose, sets, rest_seconds: rest ?? null }
}

/** Warmup items (or practice items) at a place, checked. */
export function collectWarmup(
  c: Collector,
  path: string,
  items: WarmupDraft[],
): WarmupItem[] {
  return items.map((item, index) => ({
    name: c.text(`${path}.${index}.name`, item.name, true),
    tip: c.text(`${path}.${index}.tip`, item.tip),
    dose: collectDose(c, `${path}.${index}.dose`, item.dose),
  }))
}

function collectExercise(c: Collector, path: string, draft: ExerciseDraft) {
  return {
    name: c.text(`${path}.name`, draft.name, true),
    tip: c.text(`${path}.tip`, draft.tip),
    loads: draft.loads.map((load, index) =>
      collectLoad(c, `${path}.loads.${index}`, load),
    ),
  }
}

/** A load as the API takes it, or null while it has a problem. */
export function loadFromDraft(draft: LoadDraft): Load | null {
  const c = new Collector()
  const load = collectLoad(c, 'load', draft)
  return c.issues.length === 0 ? load : null
}

/** The problems of one exercise, at its place in the program. */
export function exerciseIssues(path: string, draft: ExerciseDraft): Issue[] {
  const c = new Collector()
  collectExercise(c, path, draft)
  return c.issues
}

/** The document the draft makes, or null with the problems that keep it from being one. */
export function definitionFromDraft(draft: ProgramDraft): {
  definition: ProgramDefinition | null
  issues: Issue[]
} {
  const c = new Collector()
  const phases = draft.phases.map((phase, index) => ({
    name: c.text(`phases.${index}.name`, phase.name, true),
    note: c.text(`phases.${index}.note`, phase.note),
    weeks: c.required(`phases.${index}.weeks`, phase.weeks, 1, 52),
  }))
  const weeks = phases.reduce((sum, phase) => sum + phase.weeks, 0)
  if (weeks > LIMITS.totalWeeks) {
    c.add('phases', 'tooManyWeeks')
  }
  const definition: ProgramDefinition = {
    format: 'lifebase.program',
    version: 1,
    name: c.text('name', draft.name, true),
    description: c.text('description', draft.description),
    workouts_per_week: c.required(
      'workouts_per_week',
      draft.workoutsPerWeek,
      1,
      7,
    ),
    phases,
    day_types: draft.dayTypes.map((dayType, d) => ({
      name: c.text(`day_types.${d}.name`, dayType.name, true),
      focus: c.text(`day_types.${d}.focus`, dayType.focus),
      warmup: collectWarmup(c, `day_types.${d}.warmup`, dayType.warmup),
      variants: dayType.variants.map((variant, v) => {
        const path = `day_types.${d}.variants.${v}`
        if (variant.exercises.length === 0) {
          c.add(`${path}.exercises`, 'noExercises')
        }
        return {
          name: c.text(`${path}.name`, variant.name, true),
          warmup: collectWarmup(c, `${path}.warmup`, variant.warmup),
          exercises: variant.exercises.map((exercise, e) =>
            collectExercise(c, `${path}.exercises.${e}`, exercise),
          ),
        }
      }),
    })),
  }
  return {
    definition: c.issues.length === 0 ? definition : null,
    issues: c.issues,
  }
}

/** The API's validation details as issues: the path inside the document. */
export function issuesFromDetails(
  details: { loc: (string | number)[]; type: string }[],
): Issue[] {
  return details.map((detail) => {
    const start = detail.loc.indexOf('definition')
    const path = detail.loc
      .slice(start + 1)
      // A tagged union names its member; it is not a place in the document.
      .filter(
        (part) => part !== 'lifebase.program' && part !== 'lifebase.practice',
      )
      .join('.')
    const missing =
      detail.type === 'missing' || detail.type === 'string_too_short'
    return { path, problem: missing ? 'required' : 'invalid' }
  })
}

// Changes that keep the loads in step with the phases.

export function addPhase(draft: ProgramDraft, phase: PhaseDraft): void {
  draft.phases.push(phase)
  forEachExercise(draft, (exercise) => {
    const last = exercise.loads.at(-1)
    exercise.loads.push(last ? { ...last } : emptyLoad())
  })
}

export function removePhase(draft: ProgramDraft, index: number): void {
  draft.phases.splice(index, 1)
  forEachExercise(draft, (exercise) => exercise.loads.splice(index, 1))
}

export function movePhase(draft: ProgramDraft, from: number, to: number): void {
  move(draft.phases, from, to)
  forEachExercise(draft, (exercise) => move(exercise.loads, from, to))
}

function forEachExercise(
  draft: ProgramDraft,
  change: (exercise: ExerciseDraft) => void,
): void {
  for (const dayType of draft.dayTypes) {
    for (const variant of dayType.variants) {
      variant.exercises.forEach(change)
    }
  }
}

/** Moves an item of a list in place. */
export function move(items: unknown[], from: number, to: number): void {
  if (to < 0 || to >= items.length) {
    return
  }
  const [item] = items.splice(from, 1)
  if (item !== undefined) {
    items.splice(to, 0, item)
  }
}

/** Where workout number `sequence` (from 0) falls in a program, as the API plans it:
 * day types in turn, variants by week, phases by week with the last one repeating. */
export function planPlace(definition: ProgramDefinition, sequence: number) {
  const week = Math.floor(sequence / definition.workouts_per_week)
  const dayTypeIndex = sequence % definition.day_types.length
  const dayType = definition.day_types[dayTypeIndex]
  const variantIndex = dayType ? week % dayType.variants.length : 0
  let phaseIndex = definition.phases.length - 1
  let weeks = 0
  for (const [index, phase] of definition.phases.entries()) {
    weeks += phase.weeks
    if (week < weeks) {
      phaseIndex = index
      break
    }
  }
  return {
    dayTypeIndex,
    variantIndex,
    phaseIndex,
    dayTypeName: dayType?.name ?? '',
    variantName: dayType?.variants[variantIndex]?.name ?? '',
    phaseName: definition.phases[phaseIndex]?.name ?? '',
  }
}

export type PlanPlaceOf = ReturnType<typeof planPlace>

/** True when the same workout of the plan becomes another day type, variant or phase:
 * by its place, or by its name when blocks were reordered or renamed. */
export function placeMoved(before: PlanPlaceOf, after: PlanPlaceOf): boolean {
  return (
    before.dayTypeIndex !== after.dayTypeIndex ||
    before.variantIndex !== after.variantIndex ||
    before.phaseIndex !== after.phaseIndex ||
    before.dayTypeName !== after.dayTypeName ||
    before.variantName !== after.variantName ||
    before.phaseName !== after.phaseName
  )
}
