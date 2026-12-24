import { describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import {
  agoText,
  dateText,
  dayMonthText,
  fullDayText,
  programFileName,
  scheduleText,
  weekdaysText,
} from './format'

describe('workout formatting', () => {
  it('names the days of a schedule in the language', () => {
    expect(weekdaysText([1, 3, 5], 'en')).toBe('Mon, Wed, Fri')
    expect(weekdaysText([7], 'de')).toBe('So')
    expect(scheduleText(i18n.t, 'en', [1, 2, 3, 4, 5, 6, 7])).toBe('Every day')
  })

  it('writes days shorter or longer, as the page needs', () => {
    expect(dateText('2026-03-02', 'en')).toBe('March 2, 2026')
    expect(dayMonthText('2026-03-02', 'en')).toBe('March 2')
    expect(fullDayText('2026-03-02', 'en')).toBe('Monday, March 2')
    expect(agoText('2026-03-01', '2026-03-02', 'en')).toBe('yesterday')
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
