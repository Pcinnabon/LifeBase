import { describe, expect, it } from 'vitest'
import { demoDefinition } from '@/test/fakePrograms'
import {
  addPhase,
  definitionFromDraft,
  EMPTY_DOSE,
  draftFromDefinition,
  emptyExercise,
  emptyProgram,
  issuesFromDetails,
  loadFromDraft,
  movePhase,
  removePhase,
  type DefaultNames,
  type ProgramDraft,
} from './draft'

const names: DefaultNames = {
  phase: (number) => `Phase ${number}`,
  dayType: (number) => `Day ${number}`,
  variant: (number) => `Variant ${number}`,
}

/** A complete small draft: one phase, one day type with one exercise. */
function small(): ProgramDraft {
  const draft = emptyProgram(names)
  draft.name = 'Mine'
  const exercise = emptyExercise(1)
  exercise.name = 'Squats'
  const [load] = exercise.loads
  if (load) {
    load.repsMin = '10'
  }
  draft.dayTypes[0]?.variants[0]?.exercises.push(exercise)
  return draft
}

function problems(draft: ProgramDraft) {
  return definitionFromDraft(draft).issues
}

describe('the program draft', () => {
  it('turns a document into a draft and back without a change', () => {
    const document = demoDefinition()
    const draft = draftFromDefinition(document)

    const { definition, issues } = definitionFromDraft(draft)

    expect(issues).toEqual([])
    expect(draftFromDefinition(definition)).toEqual(draft)
    expect(definition).toMatchObject({
      name: document.name,
      workouts_per_week: document.workouts_per_week,
      phases: document.phases,
    })
    expect(definition?.day_types.map((day) => day.name)).toEqual(
      document.day_types.map((day) => day.name),
    )
  })

  it('reads a broken file without failing', () => {
    const draft = draftFromDefinition({
      name: 5,
      phases: [{ weeks: 2 }],
      day_types: [{ variants: [{ exercises: [{ name: 'Rows' }] }] }],
    })

    expect(draft.name).toBe('')
    expect(draft.phases).toEqual([{ name: '', note: '', weeks: '2' }])
    // Every exercise gets one load per phase.
    expect(draft.dayTypes[0]?.variants[0]?.exercises[0]?.loads).toHaveLength(1)
    expect(draftFromDefinition(null).dayTypes).toEqual([])
  })

  it('makes a document from a complete draft', () => {
    const { definition, issues } = definitionFromDraft(small())

    expect(issues).toEqual([])
    expect(definition).toMatchObject({
      format: 'lifebase.program',
      version: 1,
      name: 'Mine',
      workouts_per_week: 3,
      phases: [{ name: 'Phase 1', weeks: 4 }],
      day_types: [
        {
          name: 'Day 1',
          variants: [
            {
              name: 'Variant 1',
              exercises: [
                { name: 'Squats', loads: [{ sets: 3, reps_min: 10 }] },
              ],
            },
          ],
        },
      ],
    })
  })

  it('finds what is missing in a new program', () => {
    expect(problems(emptyProgram(names))).toEqual([
      { path: 'name', problem: 'required' },
      { path: 'day_types.0.variants.0.exercises', problem: 'noExercises' },
    ])
  })

  it('checks the numbers and the amount of a load', () => {
    const draft = small()
    const exercise = draft.dayTypes[0]?.variants[0]?.exercises[0]
    const load = exercise?.loads[0]
    if (!exercise || !load) {
      throw new Error('no exercise')
    }
    const path = 'day_types.0.variants.0.exercises.0.loads.0'

    Object.assign(load, { repsMin: '', sets: '0' })
    expect(problems(draft)).toEqual([
      { path: `${path}.sets`, problem: 'number' },
    ])

    Object.assign(load, { sets: '3', repsMin: '' })
    expect(problems(draft)).toEqual([{ path, problem: 'amount' }])

    Object.assign(load, { repsMin: '12', repsMax: '10' })
    expect(problems(draft)).toEqual([
      { path: `${path}.reps_max`, problem: 'repsOrder' },
    ])

    Object.assign(load, { repsMin: '', repsMax: '10' })
    expect(problems(draft)).toEqual([
      { path: `${path}.reps_min`, problem: 'repsOrder' },
    ])

    Object.assign(load, {
      repsMin: '',
      repsMax: '',
      seconds: '30',
      weight: '7,5',
      rest: '1801',
    })
    expect(problems(draft)).toEqual([
      { path: `${path}.rest_seconds`, problem: 'number' },
    ])
    load.rest = '60'
    expect(loadFromDraft(load)).toMatchObject({
      duration_seconds: 30,
      weight_kg: 7.5,
      rest_seconds: 60,
    })
    load.weight = 'heavy'
    expect(loadFromDraft(load)).toBeNull()
  })

  it('checks warmups and the length of the phases', () => {
    const draft = small()
    draft.dayTypes[0]?.warmup.push({
      name: ' ',
      tip: '',
      dose: { ...EMPTY_DOSE, note: 'easy' },
    })
    draft.phases = [
      { name: 'Long', note: '', weeks: '52' },
      { name: 'Longer', note: '', weeks: '52' },
      { name: 'Too long', note: '', weeks: '1' },
    ]

    expect(problems(draft)).toEqual([
      { path: 'phases', problem: 'tooManyWeeks' },
      { path: 'day_types.0.warmup.0.name', problem: 'required' },
    ])
  })

  it('keeps one load per phase when phases change', () => {
    const draft = small()
    const loads = () => draft.dayTypes[0]?.variants[0]?.exercises[0]?.loads

    addPhase(draft, { name: 'Second', note: '', weeks: '2' })
    expect(loads()?.map((load) => load.repsMin)).toEqual(['10', '10'])

    const second = loads()?.[1]
    if (second) {
      second.repsMin = '12'
    }
    movePhase(draft, 1, 0)
    expect(draft.phases.map((phase) => phase.name)).toEqual([
      'Second',
      'Phase 1',
    ])
    expect(loads()?.map((load) => load.repsMin)).toEqual(['12', '10'])
    movePhase(draft, 0, -1)
    expect(draft.phases[0]?.name).toBe('Second')

    removePhase(draft, 0)
    expect(loads()?.map((load) => load.repsMin)).toEqual(['10'])
  })

  it('reads the places of the API’s validation details', () => {
    expect(
      issuesFromDetails([
        {
          loc: ['body', 'definition', 'lifebase.program', 'phases', 0, 'weeks'],
          type: 'less_than_equal',
        },
        {
          loc: ['body', 'definition', 'lifebase.program', 'name'],
          type: 'string_too_short',
        },
      ]),
    ).toEqual([
      { path: 'phases.0.weeks', problem: 'invalid' },
      { path: 'name', problem: 'required' },
    ])
  })
})
