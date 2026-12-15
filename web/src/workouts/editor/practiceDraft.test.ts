import { describe, expect, it } from 'vitest'
import { demoDefinition, demoPracticeDefinition } from '@/test/fakePrograms'
import { placeMoved, planPlace } from './draft'
import { practiceDraftFrom, practiceFromDraft } from './practiceDraft'

describe('practice drafts', () => {
  it('turns a practice into a draft and back', () => {
    const practice = demoPracticeDefinition()
    const { definition, issues } = practiceFromDraft(
      practiceDraftFrom(practice),
    )
    expect(issues).toEqual([])
    // Doses come back with every field written out.
    expect(definition).toMatchObject({
      ...practice,
      items: [
        { name: 'Forward fold', dose: { duration_seconds: 45 } },
        { name: 'Twist', tip: 'Slowly.', dose: { reps_min: 5 } },
      ],
      short_items: [{ name: 'Forward fold' }],
    })
  })

  it('reads an empty document defensively', () => {
    const draft = practiceDraftFrom(null)
    expect(draft).toEqual({
      name: '',
      description: '',
      items: [],
      shortItems: [],
    })
    expect(practiceFromDraft(draft).issues).toEqual([
      { path: 'items', problem: 'noItems' },
      { path: 'name', problem: 'required' },
    ])
  })
})

describe('the place in the plan', () => {
  it('follows day types, variants by week and phases', () => {
    const definition = demoDefinition()
    expect(planPlace(definition, 0)).toMatchObject({
      dayTypeName: 'Day A',
      variantName: 'Push-ups',
      phaseName: 'Learning',
    })
    // Week 2 (workouts 3-5): the second variant of day A.
    expect(planPlace(definition, 4)).toMatchObject({
      dayTypeName: 'Day A',
      variantName: 'Rows',
    })
    // Past the last phase the last one repeats.
    expect(planPlace(definition, 300).phaseName).toBe('Building')
  })

  it('notices a moved or renamed workout', () => {
    const before = planPlace(demoDefinition(), 0)
    expect(placeMoved(before, planPlace(demoDefinition(), 0))).toBe(false)
    const renamed = demoDefinition({
      phases: [
        { name: 'Start', note: '', weeks: 2 },
        { name: 'Building', note: '', weeks: 4 },
      ],
    })
    expect(placeMoved(before, planPlace(renamed, 0))).toBe(true)
  })
})
