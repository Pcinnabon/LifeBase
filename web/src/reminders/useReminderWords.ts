import { useTranslation } from 'react-i18next'
import type {
  OpenReminderResponse,
  ReminderDefaults,
  ReminderResponse,
  ReminderTrigger,
} from '@/api/generated'
import { agoText, dayMonthText } from '@/workouts/format'
import { daysSince } from './dates'

type Part =
  | 'name'
  | 'title'
  | 'first'
  | 'action'
  | 'last'
  | 'none'
  | 'count'
  | 'due'
  | 'rule'
  | 'daily'
  | 'about'
  | 'ask'
  | 'again'

/** Longer than so many days ago, a date says more. */
const LONG_AGO = 30

/** The words of reminders: the kinds come from the server, so their keys are not known to
 * TypeScript. A test checks that every kind has them. */
export function useReminderWords() {
  const { t, i18n } = useTranslation('reminders')
  const { language } = i18n
  const word = (
    kind: string,
    part: Part,
    values: Record<string, unknown> = {},
  ): string => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
    const key = `kinds.${kind}.${part}` as 'kinds.health.weight.name'
    return t(key, values)
  }
  // The number stays with its month when a line is full.
  const date = (day: string) =>
    dayMonthText(day, language).replaceAll(' ', '\u00a0')

  const lastTime = (
    { kind, last_on: last }: OpenReminderResponse,
    today: string,
  ) =>
    last
      ? word(kind, 'last', { day: agoText(last, today, language) })
      : word(kind, 'none')

  /** What counts from the last time says how long ago that was. */
  const pause = (one: OpenReminderResponse, today: string) => {
    const days = one.last_on ? daysSince(one.last_on, today) : 0
    if (days < 1 || days > LONG_AGO) return lastTime(one, today)
    const ago = new Intl.RelativeTimeFormat(language, { numeric: 'auto' })
    return word(one.kind, 'last', { day: ago.format(-days, 'day') })
  }

  const detail = (one: OpenReminderResponse, today: string): string => {
    const byTrigger: Record<ReminderTrigger, () => string> = {
      since_last: () => pause(one, today),
      repeating: () => lastTime(one, today),
      waiting: () => word(one.kind, 'count', { count: one.count ?? 0 }),
      records: () =>
        one.due_on
          ? word(one.kind, 'due', { day: date(one.due_on) })
          : word(one.kind, 'title'),
    }
    return byTrigger[one.trigger]()
  }

  /** When a kind comes, by these settings. */
  const rhythm = (
    { kind, trigger, ...own }: ReminderResponse,
    { days, repeat }: Pick<ReminderDefaults, 'days' | 'repeat'> = own,
  ): string => {
    if (repeat) return t(`rule.${repeat}`)
    if (trigger !== 'records') return word(kind, 'rule', { count: days ?? 0 })
    return days === null
      ? t('rule.importance')
      : t('rule.before', { count: days })
  }

  /** The same with the next date, in one line. */
  const rule = (one: ReminderResponse): string => {
    if (!one.enabled) return t('rule.off')
    const often = rhythm(one)
    // The next day of a daily one goes without saying.
    return one.next_on && one.repeat && one.repeat !== 'daily'
      ? t('rule.next', { rule: often, day: date(one.next_on) })
      : often
  }

  const level = ({ importance }: Pick<ReminderDefaults, 'importance'>) =>
    importance ? t(`level.${importance}`) : null

  /** What the button that restores the defaults brings back. */
  const defaults = (one: ReminderResponse): string => {
    const parts = [
      // Something that waits has nothing to set about when it comes.
      one.trigger === 'waiting' ? null : rhythm(one, one.defaults),
      level(one.defaults),
    ].filter((part) => part !== null)
    return parts
      .map((part, index) =>
        index ? part[0].toLocaleLowerCase(language) + part.slice(1) : part,
      )
      .join(', ')
  }

  return {
    name: (kind: string) => word(kind, 'name'),
    /** A record is called by its own name. */
    title: (one: OpenReminderResponse) =>
      one.title ??
      word(
        one.kind,
        // It was never done: "for a while" would not be true.
        one.trigger === 'since_last' &&
          !one.last_on &&
          i18n.exists(`reminders:kinds.${one.kind}.first`)
          ? 'first'
          : 'title',
      ),
    action: (kind: string) => word(kind, 'action'),
    detail,
    date,
    rhythm,
    rule,
    /** "High importance"; null for records, each has its own. */
    level,
    defaults,
    /** Why a daily one goes quiet. */
    daily: (kind: string) => word(kind, 'daily'),
    /** Of something that waits: when it comes and leaves. */
    about: (kind: string) => word(kind, 'about'),
    /** Of a since_last kind: the question over its choices, and what starts the count again. */
    ask: (kind: string) => word(kind, 'ask'),
    again: (kind: string) => word(kind, 'again'),
  }
}
