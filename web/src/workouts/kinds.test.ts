import { describe, expect, it } from 'vitest'
import { demoDocument, demoProgram } from '@/test/fakePrograms'
import {
  asTrainingProgram,
  isProgramDefinition,
  isProgramSample,
} from './kinds'

const practice = demoProgram({
  kind: 'practice',
  definition: {
    format: 'lifebase.practice',
    version: 1,
    name: 'Stretching',
    description: '',
    items: [{ name: 'Fold', tip: '', dose: { duration_seconds: 30 } }],
    short_items: [],
  },
  position: null,
})

describe('program kinds', () => {
  it('tells workout programs from practices', () => {
    const program = demoProgram()

    expect(asTrainingProgram(program)?.position.week).toBe(1)
    expect(asTrainingProgram(practice)).toBeNull()
    expect(isProgramDefinition(program.definition)).toBe(true)
    expect(isProgramDefinition(practice.definition)).toBe(false)
  })

  it('keeps only sample programs', () => {
    const base = {
      code: 'x',
      name: 'X',
      description: '',
      document: demoDocument(),
    }

    expect(
      isProgramSample({
        ...base,
        kind: 'program',
        workouts_per_week: 3,
        weeks: 8,
      }),
    ).toBe(true)
    expect(
      isProgramSample({
        ...base,
        kind: 'practice',
        workouts_per_week: null,
        weeks: null,
      }),
    ).toBe(false)
  })
})
