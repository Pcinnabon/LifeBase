import type {
  PlanPosition,
  PracticeDefinition,
  ProgramDefinition,
  ProgramResponse,
  ProgramSampleSummary,
} from '@/api/generated'

/** A workout program (not a practice): it has a plan and a position in it. */
export type TrainingProgram = ProgramResponse & {
  kind: 'program'
  definition: ProgramDefinition
  position: PlanPosition
}

/** The program as a workout program, or null for a practice. */
export function asTrainingProgram(
  program: ProgramResponse,
): TrainingProgram | null {
  const { definition, position } = program
  if (definition.format !== 'lifebase.program' || position === null) {
    return null
  }
  return { ...program, kind: 'program', definition, position }
}

export function isProgramDefinition(
  definition: ProgramDefinition | PracticeDefinition,
): definition is ProgramDefinition {
  return definition.format === 'lifebase.program'
}

/** A sample workout program, with its workouts per week and weeks. */
export type ProgramSample = ProgramSampleSummary & {
  kind: 'program'
  workouts_per_week: number
  weeks: number
}

export function isProgramSample(
  sample: ProgramSampleSummary,
): sample is ProgramSample {
  return (
    sample.kind === 'program' &&
    sample.workouts_per_week !== null &&
    sample.weeks !== null
  )
}
