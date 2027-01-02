import { describe, expect, it } from 'vitest'
import type { PlanItemResponse } from '@/api/generated'
import { demoItem, PLAN_TODAY } from '@/test/fakePlans'
import { minutesOf } from './clock'
import { pickNow } from './pickNow'

const item = (title: string, changes: Partial<PlanItemResponse> = {}) =>
  demoItem(title, { day: PLAN_TODAY, ...changes })
const at = (start: string, changes: Partial<PlanItemResponse> = {}) => ({
  start,
  ...changes,
})

/** What leads at an hour: "moment: title". */
function lead(clock: string, ...items: PlanItemResponse[]) {
  const pick = pickNow(items, minutesOf(clock), PLAN_TODAY)
  return pick && `${pick.moment}: ${pick.item.title}`
}

describe('what leads the day', () => {
  it('is what goes on, before anything important', () => {
    const items = [
      item('Taxes', { importance: 'high' }),
      item('Call', at('13:00', { duration_min: 30 })),
    ]
    expect(lead('13:00', ...items)).toBe('now: Call')
    expect(lead('13:29', ...items)).toBe('now: Call')
    // Half an hour is over.
    expect(lead('13:30', ...items)).toBe('important: Taxes')
  })

  it('is the more important of two that go on, then the later one', () => {
    const lunch = item('Lunch', at('13:00', { duration_min: 60 }))
    const call = item('Call', at('13:20', { duration_min: 30 }))
    expect(lead('13:30', lunch, call)).toBe('now: Call')
    expect(lead('13:30', { ...lunch, importance: 'high' }, call)).toBe(
      'now: Lunch',
    )
  })

  it('is what starts within a quarter of an hour', () => {
    const items = [
      item('Taxes', { importance: 'high' }),
      item('Train', at('20:00')),
    ]
    expect(lead('19:44', ...items)).toBe('important: Taxes')
    expect(lead('19:45', ...items)).toBe('soon: Train')
    expect(lead('20:00', ...items)).toBe('now: Train')
  })

  it('names what starts soon while something else goes on', () => {
    const film = item('Movie', at('19:00', { duration_min: 120 }))
    const oven = item('Oven', at('19:40', { kind: 'reminder' }))
    const pick = pickNow([film, oven], minutesOf('19:30'), PLAN_TODAY)
    expect(pick?.item.title).toBe('Movie')
    expect(pick?.then?.title).toBe('Oven')
  })

  it('is something important that was missed', () => {
    const items = [
      item('Pills', at('12:00', { importance: 'high' })),
      item('Plants'),
    ]
    expect(lead('13:10', ...items)).toBe('important: Pills')
  })

  it('is for today without an hour: due first, then a workout', () => {
    const plants = item('Plants')
    const workout = item('Home basics', { source_section: 'workouts' })
    const parcel = item('Parcel', { due_day: PLAN_TODAY })
    expect(lead('13:10', plants, workout, parcel)).toBe('today: Parcel')
    expect(lead('13:10', plants, workout)).toBe('today: Home basics')
    // An hour of a later day is not today's.
    const form = item('Form', { due_day: '2026-12-30', due_time: '18:00' })
    expect(lead('13:10', form, workout)).toBe('today: Home basics')
    expect(lead('13:10', plants, item('Dinner', at('20:00')))).toBe(
      'today: Plants',
    )
  })

  it('is the workout that is higher on the member’s list', () => {
    const workout = (title: string, changes: Partial<PlanItemResponse> = {}) =>
      item(title, { source_section: 'workouts', ...changes })
    const parcel = item('Parcel')
    const list = (...titles: string[]) => {
      const leads = (...items: PlanItemResponse[]) =>
        pickNow(items, minutesOf('13:10'), PLAN_TODAY, ({ title }) =>
          titles.indexOf(title),
        )?.item.title
      return leads
    }
    const both = [parcel, workout('Strength'), workout('Routine')]
    expect(list('Routine', 'Strength')(...both)).toBe('Routine')
    expect(list('Strength', 'Routine')(...both)).toBe('Strength')
    // Also of two that are important, and of two that can wait.
    for (const importance of ['high', 'low'] as const) {
      const alike = both.map((one) => ({ ...one, importance }))
      expect(list('Routine', 'Strength')(...alike)).toBe('Routine')
      expect(list('Strength', 'Routine')(...alike)).toBe('Strength')
    }
    // An hour of its own goes before the list.
    expect(
      list('Routine', 'Strength')(
        workout('Strength', at('13:00')),
        workout('Routine'),
      ),
    ).toBe('Strength')
  })

  it('waits for its part of the day and for its steps', () => {
    const plants = item('Plants', { window: 'evening' })
    const dinner = item('Dinner', at('20:00'))
    const cream = item('Cream', {
      due_day: PLAN_TODAY,
      due_time: '19:00',
    })
    expect(lead('13:10', plants, dinner)).toBe('next: Dinner')
    expect(lead('17:00', plants, dinner)).toBe('today: Plants')
    expect(lead('13:10', item('Cook', { waits_for: 1 }), cream)).toBe(
      'today: Cream',
    )
  })

  it('is what can wait only when there is nothing else', () => {
    const shelf = item('Shelf', { importance: 'low' })
    expect(lead('13:10', shelf, item('Dinner', at('20:00')))).toBe(
      'next: Dinner',
    )
    expect(lead('13:10', shelf)).toBe('today: Shelf')
    expect(lead('13:10', item('Done', { status: 'done' }))).toBeUndefined()
    // It is over and not important: the plan asks about it, Today does not.
    expect(lead('13:10', item('Exercises', at('08:00')))).toBeUndefined()
  })
})
