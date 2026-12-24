import type { TFunction } from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import type { ProgramDocument } from '@/api/generated'
import i18n from '@/i18n'
import { demoDocument, demoRoutine } from '@/test/fakePrograms'
import { addWorkoutsTexts } from '../texts'
import {
  documentOf,
  draftOf,
  emptyDraft,
  separate,
  type ProgramDraft,
} from './draft'
import { exerciseAt, replaceExercise } from './editExercise'
import {
  addSet,
  isLoadValid,
  loadOfText,
  loadText,
  NEW_LOAD,
  secondsOf,
  timeInput,
  type LoadText,
} from './loadText'
import { isExerciseDone, isTotalValid, problemOf } from './problems'

let t: TFunction<'workouts'>
beforeAll(() => {
  addWorkoutsTexts()
  t = i18n.getFixedT('en', 'workouts')
})

/** The document as the API writes it: equal sets counted, every field present. */
function normal(document: ProgramDocument): ProgramDocument {
  return documentOf(draftOf(document))
}

describe('a program as a draft', () => {
  it('comes back the same when nothing was changed', () => {
    for (const document of [demoDocument(), demoRoutine()]) {
      const same = normal(document)
      expect(same).toMatchObject(document)
      expect(normal(same)).toEqual(same)
    }
  })

  it('shows a short version of the same exercises as one list', () => {
    const { workouts } = draftOf(demoRoutine())
    expect(workouts[0].variants).toHaveLength(1)
    expect(
      workouts[0].variants[0].stages[0].exercises.map(
        ({ name, short }) => `${name}: ${short ? short.sets.length : 'full'}`,
      ),
    ).toEqual(['Neck circles: 1', 'Squats: full', 'Plank: full'])
    expect(separate(workouts[0]).variants.map(({ short }) => short)).toEqual([
      false,
      true,
    ])
  })

  it('keeps a short version of other exercises as a list of its own', () => {
    const document = demoRoutine()
    document.workouts[0].variants[1].stages[0].exercises[0] = {
      name: 'Walk',
      sets: [{ count: 1, duration_seconds: 600 }],
    }
    expect(draftOf(document).workouts[0].variants).toHaveLength(2)
    expect(normal(document).workouts[0].variants[1]).toMatchObject({
      short: true,
      stages: [{ exercises: [{ name: 'Walk' }] }],
    })
  })

  it('reads a document with mistakes', () => {
    const draft = draftOf({
      name: 'Odd',
      total_workouts: 'ten',
      workouts: [
        {
          variants: [{ stages: [{ exercises: [{ sets: [{ reps: 'x' }] }] }] }],
        },
        'nonsense',
      ],
    })
    expect(draft).toMatchObject({ name: 'Odd', total: 'ten' })
    expect(draft.workouts).toHaveLength(2)
    expect(problemOf(t, draft)).toBe('Check the number of workouts.')
    expect(draftOf(null).workouts).toEqual([])
  })
})

describe('the problems of a draft', () => {
  const problem = (
    change: (draft: ProgramDraft) => void,
    start?: ProgramDraft,
  ) => {
    const draft = start ?? draftOf(demoDocument())
    change(draft)
    return problemOf(t, draft)
  }
  const stagesOf = (draft: ProgramDraft) => draft.workouts[0].variants[0].stages

  it('are named one at a time', () => {
    expect(problem(() => undefined)).toBeNull()
    expect(problem((draft) => void (draft.name = ' '))).toBe(
      'Give the activity a name.',
    )
    expect(problem((draft) => void (draft.workouts[1].name = ''))).toBe(
      'Give every workout a name.',
    )
    expect(problem((draft) => void (stagesOf(draft)[1].exercises = []))).toBe(
      'Main part: add an exercise.',
    )
    expect(problem((draft) => void (stagesOf(draft)[0].name = ''))).toBe(
      'Give every stage a name.',
    )
    expect(problem((draft) => void (stagesOf(draft)[1].required = false))).toBe(
      'Upper body: at least one stage has to count.',
    )
    expect(
      problem((draft) => void (stagesOf(draft)[1].exercises[0].name = '')),
    ).toBe('An exercise has no name.')
    expect(
      problem((draft) => void (stagesOf(draft)[1].exercises[0].sets = [])),
    ).toBe('Push-ups: check the sets.')
    expect(problem((draft) => void (draft.name = 'New'), emptyDraft())).toBe(
      'Add an exercise.',
    )
  })

  it('include repetitions mixed with time', () => {
    const [{ exercises }] =
      draftOf(demoRoutine()).workouts[0].variants[0].stages
    const [circles, , plank] = exercises
    expect(isExerciseDone(plank)).toBe(true)
    expect(
      isExerciseDone({ ...plank, sets: [...plank.sets, ...circles.sets] }),
    ).toBe(false)
  })

  it('include a wrong length', () => {
    expect(['', ' 12 ', '1'].every(isTotalValid)).toBe(true)
    expect(['0', '1.5', '-3', '100000'].some(isTotalValid)).toBe(false)
  })
})

describe('the load as it is typed', () => {
  const typed = (changes: Partial<LoadText['sets'][0]>, timed = false) => ({
    ...NEW_LOAD,
    timed,
    sets: [{ ...NEW_LOAD.sets[0], ...changes }],
  })

  it('reads repetitions, ranges, time and weight', () => {
    expect(loadOfText(typed({ reps: '8 – 12', weight: '7,5' })).sets).toEqual([
      {
        reps: 8,
        reps_max: 12,
        duration_seconds: null,
        to_failure: false,
        weight_kg: 7.5,
        note: '',
      },
    ])
    expect(loadOfText(typed({ time: '01:30' }, true)).sets[0]).toMatchObject({
      reps: null,
      duration_seconds: 90,
    })
    // Zero is "to failure".
    expect(loadOfText(NEW_LOAD).sets[0]).toMatchObject({
      reps: null,
      to_failure: true,
      weight_kg: null,
    })
  })

  it('refuses what cannot be done', () => {
    for (const reps of ['', '12-8', 'many', '0-5', '5000']) {
      expect(isLoadValid(typed({ reps }))).toBe(false)
    }
    expect(isLoadValid(typed({ weight: 'heavy' }))).toBe(false)
    expect(isLoadValid(typed({ time: '999:59' }, true))).toBe(false)
    expect(isLoadValid({ ...NEW_LOAD, rest: '99:00' })).toBe(false)
  })

  it('keeps "to failure" beside a number until the number changes', () => {
    const sets = [
      {
        reps: 10,
        reps_max: null,
        duration_seconds: null,
        to_failure: true,
        weight_kg: null,
        note: 'slowly',
      },
    ]
    const text = loadText({ perSide: false, rest: 0, sets })
    expect(loadOfText(text).sets).toEqual(sets)
    text.sets[0].reps = '9'
    expect(loadOfText(text).sets[0]).toMatchObject({
      reps: 9,
      to_failure: false,
      note: 'slowly',
    })
  })

  it('types time from the right and repeats the last set', () => {
    expect(timeInput('00:004')).toBe('00:04')
    expect(timeInput('00:045')).toBe('00:45')
    expect(timeInput('130')).toBe('01:30')
    expect(secondsOf('01:30')).toBe(90)
    const text = addSet(typed({ reps: '7' }))
    expect(text.sets.map(({ reps }) => reps)).toEqual(['7', '7'])
  })
})

describe('an exercise changed from an open workout', () => {
  const place = { workout: 0, variant: 0, stage: 0, exercise: 0 }

  it('gives its new words to the short version, which keeps its load', () => {
    const document = normal(demoRoutine())
    const before = exerciseAt(document, place, 'Neck circles')
    expect(before).not.toBeNull()
    const next = {
      ...before!,
      name: 'Neck tilts',
      sets: [{ count: 2, reps: 5 }],
    }
    const [{ variants }] = replaceExercise(document, place, next).workouts
    expect(variants[0].stages[0].exercises[0]).toEqual(next)
    expect(variants[1].stages[0].exercises[0]).toMatchObject({
      name: 'Neck tilts',
      sets: [{ count: 1, reps: 10 }],
    })
  })

  it('leaves another variant alone', () => {
    const document = normal(demoDocument())
    const [{ variants }] = replaceExercise(document, place, {
      name: 'Shoulder rolls',
      sets: [{ count: 1, reps: 5 }],
    }).workouts
    expect(variants[0].stages[0].exercises[0].name).toBe('Shoulder rolls')
    expect(variants[1].stages[0].exercises[0].name).toBe('Arm circles')
  })

  it('is not found once the program has another one there', () => {
    expect(exerciseAt(demoRoutine(), place, 'Old name')).toBeNull()
    expect(exerciseAt(demoRoutine(), { ...place, workout: 5 }, 'X')).toBeNull()
  })
})
