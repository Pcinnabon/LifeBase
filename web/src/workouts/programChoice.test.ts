import { describe, expect, it } from 'vitest'
import { demoDefinition } from '@/test/fakePrograms'
import { parseWeight } from './bodyWeight'
import {
  parseProgramFile,
  suggestedWeekdays,
  todayIn,
  workoutsPerWeek,
} from './programChoice'

describe('program choice helpers', () => {
  it('reads a program file and turns down anything else', () => {
    const definition = demoDefinition()
    expect(parseProgramFile(JSON.stringify(definition))).toEqual(definition)
    expect(parseProgramFile('not json')).toBeNull()
    expect(parseProgramFile('[]')).toBeNull()
    expect(
      parseProgramFile(JSON.stringify({ ...definition, format: 'other' })),
    ).toBeNull()
    expect(
      parseProgramFile(JSON.stringify({ ...definition, workouts_per_week: 8 })),
    ).toBeNull()
    expect(
      parseProgramFile(
        JSON.stringify({ ...definition, workouts_per_week: 2.5 }),
      ),
    ).toBeNull()
  })

  it('counts workouts a week and spreads the days', () => {
    expect(workoutsPerWeek({ kind: 'none' })).toBe(0)
    expect(
      workoutsPerWeek({
        kind: 'sample',
        code: 'x',
        name: 'X',
        workoutsPerWeek: 2,
      }),
    ).toBe(2)
    expect(
      workoutsPerWeek({
        kind: 'file',
        fileName: 'x.json',
        definition: demoDefinition({ workouts_per_week: 4 }),
      }),
    ).toBe(4)
    expect(suggestedWeekdays(3)).toEqual([1, 3, 5])
    expect(suggestedWeekdays(7)).toHaveLength(7)
    expect(suggestedWeekdays(0)).toEqual([])
  })

  it('gives today in a time zone as an ISO date', () => {
    expect(todayIn('Pacific/Kiritimati')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(todayIn(null)).toBe(new Date().toISOString().slice(0, 10))
  })

  it('reads a typed body weight', () => {
    expect(parseWeight('')).toBeUndefined()
    expect(parseWeight(' 72,5 ')).toBe(72.5)
    expect(parseWeight('80')).toBe(80)
    expect(parseWeight('19')).toBeNull()
    expect(parseWeight('abc')).toBeNull()
  })
})
