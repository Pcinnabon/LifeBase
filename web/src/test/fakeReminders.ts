import type {
  OpenReminderResponse,
  ReminderAnswerPut,
  ReminderImportance,
  ReminderResponse,
  ReminderUpdate,
} from '@/api/generated'
import { json, type FakeRoutes } from './fakeApi'

/** The member's today in the fake API. */
export const REMINDER_TODAY = '2026-03-04'

const BASE = '/api/v1/reminders'

const IMPORTANCE: Record<string, ReminderImportance> = {
  'health.weight': 'high',
  'watchlist.unrated': 'low',
}
const ORDER = ['high', 'normal', 'low', null]

/** Whether the settings differ from the defaults, as the server compares them. */
const compared = (one: ReminderResponse): ReminderResponse => ({
  ...one,
  changed:
    one.days !== one.defaults.days ||
    one.repeat !== one.defaults.repeat ||
    one.importance !== one.defaults.importance,
})

/** A kind that comes every day; it is open. */
export function demoReminder(
  kind = 'health.weight',
  changes: Partial<ReminderResponse> = {},
): ReminderResponse {
  const [section] = kind.split('.')
  const importance = IMPORTANCE[kind] ?? 'normal'
  return compared({
    kind,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: a kind is named after its section
    section: section as ReminderResponse['section'],
    trigger: 'repeating',
    enabled: true,
    days: null,
    repeat: 'daily',
    repeats: ['daily', 'weekly', 'biweekly', 'monthly'],
    starts_on: null,
    importance,
    changed: false,
    defaults: {
      days: changes.days ?? null,
      repeat: changes.trigger ? null : 'daily',
      importance,
    },
    open: true,
    next_on: null,
    ...changes,
  })
}

/** Something waits for the member. */
export const demoWaiting = (kind = 'watchlist.unrated') =>
  demoReminder(kind, {
    trigger: 'waiting',
    repeat: null,
    repeats: [],
    starts_on: null,
  })

/** What Today shows of a kind. */
function openOf(
  { kind, section, trigger, importance }: ReminderResponse,
  changes: Partial<OpenReminderResponse> = {},
): OpenReminderResponse {
  return {
    kind,
    section,
    trigger,
    importance: importance ?? 'normal',
    ref: '',
    title: null,
    due_on: trigger === 'waiting' ? null : REMINDER_TODAY,
    last_on: trigger === 'waiting' ? null : '2026-03-03',
    count: trigger === 'waiting' ? 2 : null,
    ...changes,
  }
}

function daysAfter(days: number): string {
  const date = new Date(`${REMINDER_TODAY}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** Reminders in memory, answered as the API does. `details` are what the open ones say;
 * several of one kind are its records. A weight closes its own. */
export function fakeReminders(
  initial: ReminderResponse[] = [],
  details: Record<
    string,
    Partial<OpenReminderResponse> | Partial<OpenReminderResponse>[]
  > = {},
): FakeRoutes {
  let kinds = initial
  let hidden: string[] = []
  const page = (items: unknown[]) =>
    json(200, {
      today: REMINDER_TODAY,
      items,
      total: items.length,
      limit: 50,
      offset: 0,
    })
  return ({ method, path, body }) => {
    const url = new URL(path, 'http://site')
    if (method === 'PUT' && url.pathname.startsWith('/api/v1/body-weights/')) {
      hidden.push('health.weight ')
      return undefined
    }
    if (!url.pathname.startsWith(BASE)) return undefined
    if (url.pathname === BASE) return page(kinds)
    if (url.pathname === `${BASE}/today`) {
      return page(
        kinds
          .filter(({ enabled, open }) => enabled && open)
          .sort(
            (a, b) => ORDER.indexOf(a.importance) - ORDER.indexOf(b.importance),
          )
          .flatMap((one) =>
            [details[one.kind] ?? {}].flat().map((words) => openOf(one, words)),
          )
          .filter(({ kind, ref }) => !hidden.includes(`${kind} ${ref}`)),
      )
    }
    const [kind, answer] = url.pathname.slice(BASE.length + 1).split('/')
    const found = kinds.find((one) => one.kind === kind)
    if (!found) return json(404, { error: { code: 'reminder_not_found' } })
    if (answer && method === 'DELETE') {
      const key = `${kind} ${url.searchParams.get('ref') ?? ''}`
      hidden = hidden.filter((one) => one !== key)
      return new Response(null, { status: 204 })
    }
    if (answer === 'reset') {
      const { days, repeat, importance } = found.defaults
      const base = {
        ...found,
        days,
        repeat,
        importance,
        starts_on: null,
        next_on: null,
        open: true,
        changed: false,
      }
      kinds = kinds.map((one) => (one === found ? base : one))
      return json(200, base)
    }
    if (answer) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends an answer
      const { answer: reply, days = 1, ref = '' } = body as ReminderAnswerPut
      hidden.push(`${kind} ${ref}`)
      return json(200, {
        hidden_until:
          reply === 'mute' ? null : daysAfter(reply === 'later' ? days : 7),
      })
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a change
    const change = body as ReminderUpdate
    const repeat = change.repeat ?? found.repeat
    const changed = compared({
      ...found,
      enabled: change.enabled ?? found.enabled,
      days: change.days ?? found.days,
      repeat,
      starts_on:
        repeat === 'daily' ? null : (change.starts_on ?? found.starts_on),
      importance: change.importance ?? found.importance,
      ...(change.starts_on
        ? {
            next_on: change.starts_on,
            open: change.starts_on === REMINDER_TODAY,
          }
        : {}),
      ...(change.days ? { open: change.days <= 1 } : {}),
    })
    kinds = kinds.map((one) => (one === found ? changed : one))
    return json(200, changed)
  }
}
