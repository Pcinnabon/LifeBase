import { expect, it } from 'vitest'
import { occurrence, upcoming } from './dates'

it('counts the dates of a row from its first one', () => {
  expect(occurrence('2027-06-14', 'daily', 1)).toBe('2027-06-15')
  expect(occurrence('2027-06-14', 'weekly', 1)).toBe('2027-06-21')
  expect(occurrence('2027-12-27', 'biweekly', 1)).toBe('2028-01-10')
  expect(occurrence('2027-11-30', 'monthly', 3)).toBe('2028-02-29')
})

it('uses the last day of a shorter month and comes back in a longer one', () => {
  expect(upcoming('2027-01-31', 'monthly', '2027-01-31', 4)).toEqual([
    '2027-01-31',
    '2027-02-28',
    '2027-03-31',
    '2027-04-30',
  ])
  // Counted from the first date, also when today is past the shorter month.
  expect(upcoming('2027-01-31', 'monthly', '2027-03-01', 2)).toEqual([
    '2027-03-31',
    '2027-04-30',
  ])
})

it('names the nearest dates that have not passed', () => {
  // Before the first one, on it, between two and long after.
  expect(upcoming('2027-06-21', 'weekly', '2027-06-14', 3)).toEqual([
    '2027-06-21',
    '2027-06-28',
    '2027-07-05',
  ])
  expect(upcoming('2027-06-21', 'weekly', '2027-06-21', 1)).toEqual([
    '2027-06-21',
  ])
  expect(upcoming('2027-06-21', 'weekly', '2027-06-22', 1)).toEqual([
    '2027-06-28',
  ])
  expect(upcoming('2024-01-01', 'biweekly', '2027-06-15', 1)).toEqual([
    '2027-06-28',
  ])
  expect(upcoming('2024-01-15', 'monthly', '2027-06-15', 1)).toEqual([
    '2027-06-15',
  ])
  expect(upcoming('2024-01-15', 'monthly', '2027-06-16', 1)).toEqual([
    '2027-07-15',
  ])
})
