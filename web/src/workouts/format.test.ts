import { describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { demoDefinition } from '@/test/fakePrograms'
import {
  dateText,
  doseText,
  durationText,
  loadView,
  phaseWeeks,
  programFileName,
  scheduleFits,
  weekdaysText,
} from './format'

const t = i18n.t

describe('workout formatting', () => {
  it('names the days of a schedule in the language', async () => {
    expect(weekdaysText([1, 3, 5], 'en')).toBe('Mon, Wed, Fri')
    expect(weekdaysText([7], 'de')).toBe('So')
    expect(dateText('2026-03-02', 'en')).toBe('March 2, 2026')
    await i18n.changeLanguage('en')
  })

  it('writes durations in minutes and seconds', () => {
    expect(durationText(t, 40)).toBe('40 s')
    expect(durationText(t, 120)).toBe('2 min')
    expect(durationText(t, 90)).toBe('1 min 30 s')
  })

  it('shows sets and reps large and the rest as labels', () => {
    expect(
      loadView(t, 'en', {
        sets: 3,
        reps_min: 10,
        reps_max: 12,
        weight_kg: 7.5,
        per_side: true,
        rest_seconds: 75,
        note: 'slow',
      }),
    ).toEqual({
      main: '3 × 10–12',
      labels: ['7.5 kg', 'each side'],
      note: 'slow',
      rest: '1 min 15 s',
    })
    expect(
      loadView(t, 'ru', { sets: 3, reps_min: 8, weight_kg: 7.5 }).labels,
    ).toEqual(['7,5 kg'])
    expect(loadView(t, 'en', { sets: 2, duration_seconds: 40 }).main).toBe(
      '2 × 40 s',
    )
    expect(
      loadView(t, 'en', { sets: 1, reps_min: 10, duration_seconds: 40 }).main,
    ).toBe('1 × 10 in 40 s')
    expect(loadView(t, 'en', { sets: 2, reps_min: 8, reps_max: 8 }).main).toBe(
      '2 × 8',
    )
    // Only a note says what to do.
    expect(loadView(t, 'en', { sets: 1, note: 'to failure' })).toEqual({
      main: null,
      labels: [],
      note: 'to failure',
      rest: null,
    })
  })

  it('writes a warmup dose in one line', () => {
    expect(doseText(t, 'en', { reps_min: 10, per_side: true })).toBe(
      '10 · each side',
    )
    expect(doseText(t, 'en', { duration_seconds: 60 })).toBe('1 min')
    expect(doseText(t, 'en', { note: 'half depth' })).toBe('half depth')
  })

  it('counts the weeks of each phase', () => {
    expect(
      phaseWeeks(demoDefinition()).map(({ first, last }) => [first, last]),
    ).toEqual([
      [1, 2],
      [3, 6],
    ])
  })

  it('checks a schedule against the workouts per week', () => {
    expect(
      scheduleFits({ weekdays: [1, 3, 5], startDate: '2026-03-02' }, 3),
    ).toBe(true)
    expect(scheduleFits({ weekdays: [1, 3], startDate: '2026-03-02' }, 3)).toBe(
      false,
    )
    expect(scheduleFits({ weekdays: [1, 3, 5], startDate: '' }, 3)).toBe(false)
  })

  it('makes a safe file name from the program name', () => {
    expect(programFileName('Full body: 8 weeks!')).toBe(
      'full-body-8-weeks.json',
    )
    expect(programFileName('Ganzkörper Übungen')).toBe(
      'ganzkörper-übungen.json',
    )
    expect(programFileName('***')).toBe('program.json')
  })
})
