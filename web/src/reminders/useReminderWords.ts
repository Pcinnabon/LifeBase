import { useTranslation } from 'react-i18next'
import type {
  OpenReminderResponse,
  ReminderResponse,
  ReminderTrigger,
} from '@/api/generated'
import { dayMonthText, pastDayText } from '@/workouts/format'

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
  | 'ask'
  | 'reset'

const DAY = 24 * 60 * 60 * 1000

/** A day in a sentence: "yesterday", "today", "tomorrow", "12 June". */
export function dayText(day: string, today: string, language: string): string {
  const away = Math.round((Date.parse(day) - Date.parse(today)) / DAY)
  if (Math.abs(away) <= 1) {
    return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(
      away,
      'day',
    )
  }
  return away < 0
    ? pastDayText(day, today, language)
    : dayMonthText(day, language)
}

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

  const detail = (one: OpenReminderResponse, today: string): string => {
    const at = (day: string) => dayText(day, today, language)
    const byTrigger: Record<ReminderTrigger, () => string> = {
      since_last: () =>
        one.last_on
          ? word(one.kind, 'last', { day: at(one.last_on) })
          : word(one.kind, 'none'),
      repeating: () =>
        [
          one.due_on && one.due_on < today
            ? t('dueSince', { day: dayMonthText(one.due_on, language) })
            : null,
          one.last_on
            ? word(one.kind, 'last', { day: at(one.last_on) })
            : word(one.kind, 'none'),
        ]
          .filter((part) => part !== null)
          .join(' · '),
      waiting: () => word(one.kind, 'count', { count: one.count ?? 0 }),
      records: () =>
        one.due_on
          ? word(one.kind, 'due', { day: at(one.due_on) })
          : word(one.kind, 'title'),
    }
    return byTrigger[one.trigger]()
  }

  /** When a kind comes, in one line. */
  const rule = (one: ReminderResponse, today: string): string => {
    if (!one.enabled) return t('rule.off')
    if (one.trigger === 'since_last') {
      return word(one.kind, 'rule', { count: one.days ?? 0 })
    }
    if (one.trigger === 'repeating' && one.repeat) {
      const often = t(`rule.${one.repeat}`)
      // The next day of a daily one goes without saying.
      return one.next_on && one.repeat !== 'daily'
        ? t('rule.next', {
            rule: often,
            day: dayText(one.next_on, today, language),
          })
        : often
    }
    if (one.trigger === 'records') {
      return one.days === null
        ? t('rule.importance')
        : t('rule.before', { count: one.days })
    }
    return t('rule.waiting')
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
    rule,
    /** Of a since_last kind: the question over its choices, and what starts the count again. */
    ask: (kind: string) => word(kind, 'ask'),
    reset: (kind: string) => word(kind, 'reset'),
    until: (day: string, today: string) =>
      t('until', { day: dayText(day, today, language) }),
  }
}
