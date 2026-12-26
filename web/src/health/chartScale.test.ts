import { describe, expect, it } from 'vitest'
import { chartScale, middleDay, roomFor } from './chartScale'

describe('chartScale', () => {
  it('includes the goal and leaves its value to its own label', () => {
    expect(chartScale([73.6, 73.1, 72.4], 70)).toEqual({
      low: 70,
      high: 74,
      ticks: [72, 74],
    })
  })

  it('takes a smaller step without a goal', () => {
    expect(chartScale([73.6, 72.4], null)).toEqual({
      low: 72,
      high: 74,
      ticks: [72, 73, 74],
    })
  })

  it('stays readable for a goal far away', () => {
    expect(chartScale([101.5, 98], 70).ticks).toEqual([60, 80, 100, 120])
  })

  it('gives a flat line some height', () => {
    expect(chartScale([72, 72], null)).toEqual({
      low: 72,
      high: 73,
      ticks: [72, 73],
    })
  })
})

describe('middleDay', () => {
  it('is the day halfway, over the end of a month too', () => {
    expect(middleDay('2026-06-01', '2026-06-14')).toBe('2026-06-07')
    expect(middleDay('2026-02-27', '2026-03-03')).toBe('2026-03-01')
  })

  it('is absent between neighbours', () => {
    expect(middleDay('2026-06-01', '2026-06-02')).toBeNull()
  })
})

describe('roomFor', () => {
  it('leaves room for words over a line at the top of the scale', () => {
    expect(roomFor(24, 0, 182)).toBe(24)
  })

  it('counts what is already above a line further down', () => {
    expect(roomFor(24, 0.1, 182)).toBe(7)
    expect(roomFor(24, 0.5, 182)).toBe(0)
    expect(roomFor(24, 1, 182)).toBe(0)
  })
})
