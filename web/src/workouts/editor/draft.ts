/**
 * A program while it is being edited. It is the document (docs/program-format.md) with
 * two differences that make it easier to work with:
 *
 * - equal sets in a row are written out one by one;
 * - a workout with one full version and a short one made of the same exercises is one
 *   list, where every exercise says what is left of it on a busy day (`short`).
 *
 * `draftOf` also reads a document with mistakes, so the member can correct it: what is
 * missing stays empty and `problems.ts` finds it.
 */
import type {
  PlanSet,
  ProgramDocument,
  ProgramExercise,
  ProgramSets,
  ProgramStage,
  ProgramVariant,
  ProgramWorkout,
} from '@/api/generated'
import { MAX_SETS } from '../limits'

/** How much of an exercise is done. */
export interface LoadDraft {
  perSide: boolean
  /** Seconds; 0 for none. */
  rest: number
  sets: PlanSet[]
}

export interface ExerciseDraft extends LoadDraft {
  key: string
  name: string
  hint: string
  description: string
  /** Its load in the short version; null when it is left out of it. */
  short: LoadDraft | null
}

export interface StageDraft {
  key: string
  name: string
  required: boolean
  exercises: ExerciseDraft[]
}

export interface VariantDraft {
  key: string
  short: boolean
  stages: StageDraft[]
}

export interface WorkoutDraft {
  key: string
  name: string
  variants: VariantDraft[]
}

export interface ProgramDraft {
  name: string
  description: string
  /** As typed; empty for no end. */
  total: string
  daysPerWeek: number | null
  workouts: WorkoutDraft[]
}

let made = 0
/** A key for lists: parts of a document have no identity of their own. */
export function newKey(): string {
  made += 1
  return `part-${made}`
}

type Raw = Record<string, unknown>

function asObject(value: unknown): Raw {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- every field is checked where it is read
  return typeof value === 'object' && value !== null ? (value as Raw) : {}
}

function asList(value: unknown): Raw[] {
  return Array.isArray(value) ? value.map(asObject) : []
}

function asText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).trim()
    : ''
}

function asNumber(value: unknown): number | null {
  const number =
    typeof value === 'number' || (typeof value === 'string' && value.trim())
      ? Number(value)
      : Number.NaN
  return Number.isFinite(number) && number >= 0 ? number : null
}

function asWhole(value: unknown): number | null {
  const number = asNumber(value)
  return number === null ? null : Math.round(number)
}

/** Sets written out one by one. */
export function expandSets(sets: unknown): PlanSet[] {
  return asList(sets)
    .flatMap((set) => {
      const one: PlanSet = {
        reps: asWhole(set.reps),
        reps_max: asWhole(set.reps_max),
        duration_seconds: asWhole(set.duration_seconds),
        to_failure: set.to_failure === true,
        weight_kg: asNumber(set.weight_kg) || null,
        note: asText(set.note),
      }
      return Array<PlanSet>(Math.max(1, asWhole(set.count) ?? 1)).fill(one)
    })
    .slice(0, MAX_SETS)
}

function loadOf(exercise: Raw): LoadDraft {
  return {
    perSide: exercise.per_side === true,
    rest: asWhole(exercise.rest_seconds) ?? 0,
    sets: expandSets(exercise.sets),
  }
}

function stageOf(stage: Raw): StageDraft {
  return {
    key: newKey(),
    name: asText(stage.name),
    required: stage.required !== false,
    exercises: asList(stage.exercises).map((exercise) => ({
      ...loadOf(exercise),
      key: newKey(),
      name: asText(exercise.name),
      hint: asText(exercise.hint),
      description: asText(exercise.description),
      short: null,
    })),
  }
}

function isSameExercise(a: ExerciseDraft, b: ExerciseDraft): boolean {
  return (
    a.name === b.name && a.hint === b.hint && a.description === b.description
  )
}

/**
 * The full version with the loads of the short one added to its exercises, or null when
 * the short one is something else: another exercise, order or stage.
 */
function joinShort(
  full: VariantDraft,
  short: VariantDraft,
): VariantDraft | null {
  const left = [...short.stages]
  const stages = full.stages.map((stage) => {
    const match = left[0]
    if (
      !match ||
      match.name !== stage.name ||
      match.required !== stage.required
    ) {
      return stage
    }
    left.shift()
    const loads = [...match.exercises]
    const exercises = stage.exercises.map((exercise) => {
      const next = loads[0]
      if (!next || !isSameExercise(next, exercise)) return exercise
      loads.shift()
      const { perSide, rest, sets } = next
      return { ...exercise, short: { perSide, rest, sets } }
    })
    return loads.length === 0 ? { ...stage, exercises } : null
  })
  return left.length === 0 && stages.every((stage) => stage !== null)
    ? { ...full, stages }
    : null
}

/** The short version of a joined list as a variant of its own; null when there is none. */
export function shortOf(variant: VariantDraft): VariantDraft | null {
  const stages = variant.stages
    .map((stage) => ({
      ...stage,
      key: newKey(),
      exercises: stage.exercises.flatMap((exercise) =>
        exercise.short
          ? {
              ...exercise,
              ...exercise.short,
              key: newKey(),
              short: null,
            }
          : [],
      ),
    }))
    .filter((stage) => stage.exercises.length > 0)
  return stages.length > 0 ? { key: newKey(), short: true, stages } : null
}

/** Each version of a workout as a list of its own: for a second variant (A and B). */
export function separate(workout: WorkoutDraft): WorkoutDraft {
  return {
    ...workout,
    variants: workout.variants.flatMap((variant) => {
      const short = shortOf(variant)
      const full: VariantDraft = {
        ...variant,
        stages: variant.stages.map((stage) => ({
          ...stage,
          exercises: stage.exercises.map((exercise) => ({
            ...exercise,
            short: null,
          })),
        })),
      }
      return short ? [full, short] : [full]
    }),
  }
}

function workoutOf(workout: Raw): WorkoutDraft {
  const variants: VariantDraft[] = asList(workout.variants).map((variant) => ({
    key: newKey(),
    short: variant.short === true,
    stages: asList(variant.stages).map(stageOf),
  }))
  const [full, short] = [...variants].sort(
    (a, b) => Number(a.short) - Number(b.short),
  )
  const joined =
    variants.length === 2 && !full.short && short.short
      ? joinShort(full, short)
      : null
  return {
    key: newKey(),
    name: asText(workout.name),
    variants: joined ? [joined] : variants,
  }
}

/** A document, also one with mistakes, ready for editing. */
export function draftOf(document: unknown): ProgramDraft {
  const program = asObject(document)
  return {
    name: asText(program.name),
    description: asText(program.description),
    total: asText(program.total_workouts),
    daysPerWeek: asWhole(program.days_per_week) || null,
    workouts: asList(program.workouts).map(workoutOf),
  }
}

export function emptyStage(name = '', required = true): StageDraft {
  return { key: newKey(), name, required, exercises: [] }
}

export function emptyWorkout(name = ''): WorkoutDraft {
  return {
    key: newKey(),
    name,
    variants: [{ key: newKey(), short: false, stages: [emptyStage()] }],
  }
}

/** A program from scratch: a name and one exercise are enough to save it. */
export function emptyDraft(): ProgramDraft {
  return {
    name: '',
    description: '',
    total: '',
    daysPerWeek: null,
    workouts: [emptyWorkout()],
  }
}

/** The same variant to change further: variant B starts as a copy of A. */
export function copyOf(variant: VariantDraft): VariantDraft {
  return {
    ...variant,
    key: newKey(),
    stages: variant.stages.map((stage) => ({
      ...stage,
      key: newKey(),
      exercises: stage.exercises.map((exercise) => ({
        ...exercise,
        key: newKey(),
      })),
    })),
  }
}

function setsOf(sets: readonly PlanSet[]): ProgramSets[] {
  const packed: ProgramSets[] = []
  let last = ''
  for (const set of sets) {
    const same = JSON.stringify(set)
    const before = packed.at(-1)
    if (before && same === last) {
      before.count = (before.count ?? 1) + 1
    } else {
      packed.push({ count: 1, ...set })
    }
    last = same
  }
  return packed
}

/** The fields of the document for an exercise. */
export function exerciseOf(
  exercise: Omit<ExerciseDraft, 'key' | 'short'>,
): ProgramExercise {
  return {
    name: exercise.name,
    hint: exercise.hint,
    description: exercise.description,
    per_side: exercise.perSide,
    rest_seconds: exercise.rest || null,
    sets: setsOf(exercise.sets),
  }
}

function stagesOf(stages: readonly StageDraft[]): ProgramStage[] {
  return stages.map(({ name, required, exercises }) => ({
    name,
    required,
    exercises: exercises.map(exerciseOf),
  }))
}

/** The document to save. Only a draft without problems makes one the API accepts. */
export function documentOf(draft: ProgramDraft): ProgramDocument {
  return {
    format: 'lifebase.program',
    version: 2,
    name: draft.name.trim(),
    description: draft.description.trim(),
    days_per_week: draft.daysPerWeek,
    total_workouts: draft.total.trim() ? Number(draft.total) : null,
    workouts: draft.workouts.map((workout): ProgramWorkout => ({
      name: workout.name.trim() || draft.name.trim(),
      variants: separate(workout).variants.map(
        ({ short, stages }): ProgramVariant => ({
          short,
          stages: stagesOf(stages),
        }),
      ),
    })),
  }
}
