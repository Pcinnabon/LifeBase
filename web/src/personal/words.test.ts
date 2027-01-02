import { describe, expect, it } from 'vitest'
import type { ErrandRepeat } from '@/api/generated'
import i18n from '@/i18n'
import ru from '@/locales/ru/personal.json'
import { addPersonalTexts } from './texts'
import {
  daysText,
  headingOf,
  repeatShortText,
  repeatText,
  whenText,
} from './words'

addPersonalTexts()
const TODAY = '2026-12-29'
const english = i18n.getFixedT('en', 'personal')
const russian = i18n.getFixedT('ru', 'personal')

describe('how often an errand repeats', () => {
  it.each<[ErrandRepeat, string, string]>([
    [{ unit: 'day' }, 'every day', 'every day'],
    [{ unit: 'day', every: 2 }, 'every other day', 'every other day'],
    [{ unit: 'day', every: 3 }, 'every 3 days', 'every 3 days'],
    // One day of the week stands at the end of the row, several do not.
    [{ unit: 'week', weekdays: [4] }, 'every week', 'every week, Thu'],
    [
      { unit: 'week', weekdays: [1, 4] },
      'every week, Mon, Thu',
      'every week, Mon, Thu',
    ],
    [
      { unit: 'week', weekdays: [1, 2, 3, 4, 5, 6, 7] },
      'every day',
      'every day',
    ],
    [{ unit: 'week', weekdays: [1, 2, 3, 4, 5] }, 'on weekdays', 'on weekdays'],
    [{ unit: 'month', month_day: 24 }, 'every month', 'every month, on day 24'],
    [
      { unit: 'after_done', every: 5 },
      '5 days after it is done',
      '5 days after it is done',
    ],
  ])('%j is short in a list', (rule, short, full) => {
    expect(repeatShortText(rule, 'en', english)).toBe(short)
    expect(repeatText(rule, 'en', english)).toBe(full)
  })

  it('is as short in Russian', () => {
    const short = (rule: ErrandRepeat) => repeatShortText(rule, 'ru', russian)
    expect(short({ unit: 'day', every: 2 })).toBe(ru.repeat.single.otherDay)
    expect(short({ unit: 'week', weekdays: [4] })).toBe(ru.repeat.single.week)
    expect(short({ unit: 'month', month_day: 24 })).toBe(ru.repeat.single.month)
  })

  it('names a day of the month by its gender in Russian', () => {
    const { nth, ...texts } = ru.repeat
    const form = (week: number, weekday: number) =>
      repeatText({ unit: 'month', week, weekdays: [weekday] }, 'ru', russian)
    const start = (text: string) => text.replace('{{weekday}}', '')
    expect(form(2, 2)).toContain(start(nth['2']))
    expect(form(2, 6)).toContain(start(nth['2_feminine']))
    expect(form(1, 7)).toContain(start(nth['1_neuter']))
    expect(form(-1, 3)).toContain(start(texts.lastWeekday_feminine))
    expect(form(-1, 5)).toContain(start(texts.lastWeekday_feminine))
    expect(form(-1, 7)).toContain(start(texts.lastWeekday_neuter))
  })
})

describe('the day of an errand', () => {
  it('is named as shortly as the next days allow', () => {
    const text = (...days: string[]) => daysText(days, 'en')
    expect(text('2027-01-10', '2027-01-17')).toBe('January 10 and 17')
    expect(text('2026-12-30', '2027-01-06')).toBe('December 30 and January 6')
    expect(text('2026-12-30', '2027-12-30')).toBe(
      'December 30, 2026 and December 30, 2027',
    )
  })

  it('stands over a block with its date apart', () => {
    expect(headingOf('2026-12-30', TODAY, 'en', english)).toEqual({
      title: 'Tomorrow',
      note: 'Wed, Dec 30',
    })
    expect(headingOf('2027-01-11', TODAY, 'en', english)).toEqual({
      title: 'Monday',
      note: 'Jan 11',
    })
    // Russian shortens a month with a dot, which a heading does not need.
    expect(headingOf('2027-01-11', TODAY, 'ru', russian).note).toMatch(
      /^11 \p{L}+$/u,
    )
  })

  it('has its day of the week written out on the page of the errand', () => {
    const last = { date: '2027-01-03', time: null, end: null, deadline: true }
    expect(whenText(last, TODAY, 'en', english)).toBe('by Sun, January 3')
    expect(whenText(last, TODAY, 'en', english, true)).toBe(
      'by Sunday, January 3',
    )
  })

  it('has its end when it lasts', () => {
    const work = { date: TODAY, time: '10:00', end: '19:00', deadline: false }
    expect(whenText(work, TODAY, 'en', english)).toBe('today, 10:00–19:00')
  })
})
