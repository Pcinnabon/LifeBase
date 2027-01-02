import type {
  ErrandClosed,
  ErrandCreate,
  ErrandDetails,
  ErrandHome,
  ErrandImportance,
  ErrandLabelResponse,
  ErrandMove,
  ErrandPerson,
  ErrandRepeat,
  ErrandResponse,
  ErrandsCheck,
  ErrandStatus,
  ErrandStepResponse,
  ErrandTemplateResponse,
  ErrandTemplateSave,
  ErrandUpdate,
  FriendPerson,
} from '@/api/generated'
import { json, type FakeRoutes } from './fakeApi'

export const ERRANDS_TODAY = '2026-03-04'

/** An errand as the fake backend keeps it; what the API derives is derived here too. */
export interface FakeErrand {
  id: string
  title: string
  notes: string
  importance: ErrandImportance
  status: ErrandStatus
  date: string | null
  time: string | null
  end: string | null
  busy: boolean
  deadline: boolean
  /** Null: the member's own. */
  owner: string | null
  /** Who has it: "me" or the id of a person. */
  person: string | null
  accepted: boolean
  declinedBy: string | null
  labels: string[]
  steps: ErrandStepResponse[]
  repeat: ErrandRepeat | null
  /** The same for every errand of a series. */
  series: string | null
  closedAt: string | null
  closedBy: string | null
}

export interface FakeErrands {
  today: string
  me: ErrandPerson
  friends: FriendPerson[]
  labels: Omit<ErrandLabelResponse, 'open_count'>[]
  templates: ErrandTemplateResponse[]
  errands: FakeErrand[]
  request: string
  /** What reading an assistant's answer gives. */
  check: ErrandsCheck
}

let ids = 0
export function fakeId(): string {
  ids += 1
  return `00000000-0000-4000-9000-${String(ids).padStart(12, '0')}`
}

export function fakeErrand(changes: Partial<FakeErrand> = {}): FakeErrand {
  return {
    id: fakeId(),
    title: 'Buy a lamp',
    notes: '',
    importance: 'normal',
    status: 'open',
    date: null,
    time: null,
    end: null,
    busy: false,
    deadline: false,
    owner: null,
    person: null,
    accepted: false,
    declinedBy: null,
    labels: [],
    steps: [],
    series: changes.repeat ? fakeId() : null,
    repeat: null,
    closedAt: null,
    closedBy: null,
    ...changes,
  }
}

export function noErrands(changes: Partial<FakeErrands> = {}): FakeErrands {
  return {
    today: ERRANDS_TODAY,
    me: {
      id: 'me',
      display_name: 'Demo User',
      default_avatar: null,
      avatar_url: null,
    },
    friends: [],
    labels: [],
    templates: [],
    errands: [],
    request: 'The rules for an assistant',
    check: {
      errands: [],
      problem: { code: 'no_json', near: null, line: null },
    },
    ...changes,
  }
}

// ---- Days ----

const dateOf = (day: string) => new Date(`${day}T00:00:00Z`)
const textOf = (date: Date) => date.toISOString().slice(0, 10)

export function addDays(day: string, count: number): string {
  const date = dateOf(day)
  date.setUTCDate(date.getUTCDate() + count)
  return textOf(date)
}

const weekdayOf = (day: string) => dateOf(day).getUTCDay() || 7
const lastDayOf = (year: number, month: number) =>
  new Date(Date.UTC(year, month + 1, 0)).getUTCDate()

/** The day a rule names in a month, `month` counted from the year 0. */
function dayInMonth(
  { month_day: number, week, weekdays = [] }: ErrandRepeat,
  months: number,
): string | null {
  const year = Math.floor(months / 12)
  const month = months % 12
  const last = lastDayOf(year, month)
  const at = (day: number) => textOf(new Date(Date.UTC(year, month, day)))
  if (week) {
    const days = Array.from({ length: last }, (_, index) =>
      at(index + 1),
    ).filter((day) => weekdays.includes(weekdayOf(day)))
    return days.at(week === -1 ? -1 : week - 1) ?? null
  }
  return at(number === -1 ? last : Math.min(number ?? 1, last))
}

/** The first day of a rule after a day; the rule counts from `start`. */
export function nextDayOf(
  repeat: ErrandRepeat,
  start: string,
  after: string,
): string {
  const { unit, every = 1 } = repeat
  if (unit === 'month' || unit === 'year') {
    const step = unit === 'month' ? every : every * 12
    const from = dateOf(start)
    let months =
      from.getUTCFullYear() * 12 +
      (unit === 'year' && repeat.month ? repeat.month - 1 : from.getUTCMonth())
    for (;;) {
      const day = dayInMonth(repeat, months)
      if (day && day > after) return day
      months += step
    }
  }
  const monday = addDays(start, 1 - weekdayOf(start))
  let day = after
  for (;;) {
    day = addDays(day, 1)
    const passed =
      (dateOf(day).getTime() - dateOf(start).getTime()) / 86_400_000
    if (unit === 'week') {
      const weeks = Math.floor(
        (dateOf(day).getTime() - dateOf(monday).getTime()) / (7 * 86_400_000),
      )
      const days = repeat.weekdays?.length
        ? repeat.weekdays
        : [weekdayOf(start)]
      if (weeks % every === 0 && days.includes(weekdayOf(day))) return day
    } else if (passed % every === 0) {
      return day
    }
  }
}

/** What the member left out follows the day of the errand. */
function fullRule(repeat: ErrandRepeat, day: string): ErrandRepeat {
  const date = dateOf(day)
  const full = { weekdays: [], month_day: null, week: null, month: null }
  switch (repeat.unit) {
    case 'week':
      return {
        ...full,
        ...repeat,
        weekdays: repeat.weekdays?.length ? repeat.weekdays : [weekdayOf(day)],
      }
    case 'month':
      return {
        ...full,
        ...repeat,
        month_day: repeat.week ? null : (repeat.month_day ?? date.getUTCDate()),
      }
    case 'year':
      return {
        ...full,
        ...repeat,
        month_day: repeat.month_day ?? date.getUTCDate(),
        month: repeat.month ?? date.getUTCMonth() + 1,
      }
    default:
      return { ...full, ...repeat }
  }
}

// ---- The API ----

const WEIGHT = { high: 0, normal: 1, low: 2 }

const byDay = (a: FakeErrand, b: FakeErrand) =>
  (a.date ?? '9999').localeCompare(b.date ?? '9999') ||
  (a.time ?? '99').localeCompare(b.time ?? '99') ||
  WEIGHT[a.importance] - WEIGHT[b.importance]

const error = (status: number, code: string) =>
  json(status, { error: { code } })

const page = (items: unknown[], url: URL) => {
  const limit = Number(url.searchParams.get('limit') ?? 50)
  const offset = Number(url.searchParams.get('offset') ?? 0)
  return json(200, {
    items: items.slice(offset, offset + limit),
    total: items.length,
    limit,
    offset,
  })
}

/** The section in memory, as the API answers. `data` changes with every request. */
export function fakeErrands(data: FakeErrands = noErrands()): FakeRoutes {
  const personOf = (id: string | null): ErrandPerson | null => {
    if (id === 'me') return data.me
    const found = data.friends.find((one) => one.id === id)
    return found
      ? {
          id: found.id,
          display_name: found.display_name,
          default_avatar: found.default_avatar,
          avatar_url: found.avatar_url,
        }
      : null
  }

  /** The member does it, not a friend. */
  const isMine = ({ person }: FakeErrand) => person === null || person === 'me'

  const describe = (one: FakeErrand): ErrandResponse => {
    const open = one.status === 'open'
    return {
      id: one.id,
      title: one.title,
      notes: one.notes,
      importance: one.importance,
      status: one.status,
      late: open && one.date !== null && one.date < data.today,
      date: one.date,
      time: one.time,
      end: one.end,
      busy: one.busy,
      deadline: one.deadline,
      owner: personOf(one.owner),
      person: personOf(one.person),
      accepted: one.accepted,
      declined_by: personOf(one.declinedBy),
      can_edit: open && one.owner === null,
      can_close: open && isMine(one),
      labels: data.labels
        .filter(({ id }) => one.labels.includes(id))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(({ id, name, icon }) => ({ id, name, icon })),
      steps_done: one.steps.filter(({ done }) => done).length,
      steps_total: one.steps.length,
      repeat: one.repeat,
      origin: 'user',
      closed_at: one.closedAt,
      closed_by: one.closedAt ? personOf(one.closedBy ?? 'me') : null,
      created_at: `${data.today}T06:00:00Z`,
      updated_at: `${data.today}T06:00:00Z`,
    }
  }

  const details = (one: FakeErrand): ErrandDetails => {
    const next: string[] = []
    if (one.repeat && one.repeat.unit !== 'after_done' && one.date) {
      let day = one.date
      while (next.length < 3) {
        day = nextDayOf(one.repeat, one.date, day)
        if (one.repeat.until && day > one.repeat.until) break
        next.push(day)
      }
    }
    return {
      ...describe(one),
      steps: one.steps,
      next_dates: next,
    }
  }

  /** A friend asks for it and has no answer yet: it is in no other list. */
  const isAsked = (one: FakeErrand) =>
    one.owner !== null && !one.accepted && one.status === 'open'
  const isGiven = (one: FakeErrand) => one.owner === null && !isMine(one)

  const listed = (url: URL): FakeErrand[] => {
    const { searchParams: params } = url
    const whose = params.get('whose')
    const when = params.get('when')
    const label = params.get('label_id')
    const importance = params.get('importance')
    const search = params.get('q')?.toLowerCase()
    const view = params.get('view') ?? 'open'
    const closed = view !== 'open'
    return data.errands
      .filter((one) => (one.status !== 'open') === closed)
      .filter(
        ({ status, closedAt }) =>
          view !== 'done_today' ||
          (status === 'done' && !!closedAt?.startsWith(data.today)),
      )
      .filter((one) => isAsked(one) === (whose === 'asked'))
      .filter((one) => whose !== 'given' || isGiven(one))
      .filter((one) => whose !== 'mine' || isMine(one))
      .filter(
        ({ date }) =>
          !when ||
          (date !== null &&
            (when === 'today' ? date <= data.today : date > data.today)),
      )
      .filter((one) => !label || one.labels.includes(label))
      .filter(
        (one) => params.get('unlabelled') !== 'true' || one.labels.length === 0,
      )
      .filter((one) => !importance || one.importance === importance)
      .filter(
        (one) => params.get('repeating') !== 'true' || one.repeat !== null,
      )
      .filter((one) => !search || one.title.toLowerCase().includes(search))
      .sort(
        closed
          ? (a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? '')
          : byDay,
      )
  }

  const home = (): ErrandHome => {
    const open = data.errands
      .filter(({ status }) => status === 'open')
      .sort(byDay)
    const asked = open.filter(isAsked)
    const mine = open.filter((one) => !isAsked(one))
    const ahead = mine.filter(({ date }) => date !== null && date > data.today)
    const until = mine.filter(({ date }) => date !== null && date <= data.today)
    return {
      empty: data.errands.length === 0,
      today: until.length,
      late: until.filter(({ date }) => date !== data.today).length,
      late_on: until.find(({ date }) => date !== data.today)?.date ?? null,
      ahead: ahead.length,
      ahead_on: ahead[0]?.date ?? null,
      given: mine.filter(isGiven).length,
      asked: asked.length,
      asked_by: personOf(asked[0]?.owner ?? null),
      unlabelled: mine.filter(({ labels }) => labels.length === 0).length,
    }
  }

  const give = (one: FakeErrand, person: string | null) => {
    if (one.person !== person) one.accepted = false
    one.person = person
    one.declinedBy = null
  }

  const create = (body: ErrandCreate): FakeErrand => {
    const one = fakeErrand({
      title: body.title,
      notes: body.notes ?? '',
      importance: body.importance ?? 'normal',
      date: body.date ?? null,
      time: body.time ?? null,
      end: body.end ?? null,
      busy: body.busy ?? false,
      deadline: body.deadline ?? false,
      labels: body.label_ids ?? [],
      steps: (body.steps ?? []).map((text) => ({
        id: fakeId(),
        text,
        done: false,
      })),
      ...(body.id ? { id: body.id } : {}),
    })
    give(one, body.person_id ?? null)
    if (body.repeat) setRepeat(one, body.repeat)
    data.errands.push(one)
    return one
  }

  const setRepeat = (one: FakeErrand, repeat: ErrandRepeat | null) => {
    if (!repeat) {
      one.repeat = null
      one.series = null
      return
    }
    const wanted = one.date ?? data.today
    one.repeat = fullRule(repeat, wanted)
    one.series ??= fakeId()
    one.date =
      repeat.unit === 'after_done' || repeat.unit === 'day'
        ? wanted
        : nextDayOf(one.repeat, wanted, addDays(wanted, -1))
  }

  const close = (one: FakeErrand, status: ErrandStatus): ErrandClosed => {
    one.status = status
    one.closedAt = `${data.today}T12:${String(data.errands.filter(({ closedAt }) => closedAt?.startsWith(data.today)).length % 60).padStart(2, '0')}:00Z`
    one.closedBy = null
    let next: FakeErrand | null = null
    if (one.repeat && one.date) {
      const yesterday = addDays(data.today, -1)
      const day =
        one.repeat.unit === 'after_done'
          ? addDays(data.today, one.repeat.every ?? 1)
          : nextDayOf(
              one.repeat,
              one.date,
              one.date > yesterday ? one.date : yesterday,
            )
      if (!one.repeat.until || day <= one.repeat.until) {
        next = {
          ...one,
          id: fakeId(),
          status: 'open',
          date: day,
          closedAt: null,
          steps: one.steps.map(({ text }) => ({
            id: fakeId(),
            text,
            done: false,
          })),
        }
        data.errands.push(next)
      }
    }
    return { errand: describe(one), next: next && describe(next) }
  }

  const update = (one: FakeErrand, body: ErrandUpdate) => {
    const { person_id: person, label_ids: labels, steps, repeat } = body
    if (body.title) one.title = body.title
    if (typeof body.notes === 'string') one.notes = body.notes
    if (body.importance) one.importance = body.importance
    if (body.date !== undefined) one.date = body.date
    if (body.time !== undefined) one.time = body.time
    if (body.end !== undefined) one.end = body.end
    if (typeof body.busy === 'boolean') one.busy = body.busy
    if (typeof body.deadline === 'boolean') one.deadline = body.deadline
    if (person !== undefined) give(one, person)
    if (labels) one.labels = labels
    if (steps) {
      one.steps = steps.map(({ id, text }) => ({
        id: id ?? fakeId(),
        text,
        done: one.steps.find((step) => step.id === id)?.done ?? false,
      }))
    }
    if (repeat !== undefined) setRepeat(one, repeat)
  }

  const onErrand = (
    one: FakeErrand,
    action: string | undefined,
    method: string,
    body: unknown,
  ): Response | undefined => {
    if (!action && method === 'GET') return json(200, details(one))
    if (!action && method === 'DELETE') {
      data.errands = data.errands.filter((other) => other !== one)
      return new Response(null, { status: 204 })
    }
    if (action === 'reopen') {
      data.errands = data.errands.filter(
        ({ series, status }) =>
          !one.series || series !== one.series || status !== 'open',
      )
      one.status = 'open'
      one.closedAt = null
      return json(200, details(one))
    }
    if (one.status !== 'open') return error(409, 'errand_closed')
    if (!action && method === 'PATCH') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends an ErrandUpdate
      update(one, body as ErrandUpdate)
      return json(200, details(one))
    }
    if (action === 'done' || action === 'skip') {
      return json(200, close(one, action === 'done' ? 'done' : 'skipped'))
    }
    if (action === 'move') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends an ErrandMove
      const { date, time } = body as ErrandMove
      one.date = date ?? null
      one.time = time ?? null
      return json(200, details(one))
    }
    if (action === 'accept') {
      one.accepted = true
      return json(200, details(one))
    }
    if (action === 'decline') {
      data.errands = data.errands.filter((other) => other !== one)
      return new Response(null, { status: 204 })
    }
    const step = one.steps.find(({ id }) => `steps/${id}` === action)
    if (step) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends an ErrandStepDone
      step.done = (body as { done: boolean }).done
      return json(200, details(one))
    }
    return undefined
  }

  /** The labels and the templates: lists where a row is added, changed and deleted. */
  const onRow = <Row extends { id: string }>(
    rows: Row[],
    id: string | undefined,
    method: string,
    body: Partial<Row>,
  ): Response | undefined => {
    if (!id) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends every field but the id
      const row = { ...body, id: fakeId() } as Row
      rows.push(row)
      return json(201, row)
    }
    const index = rows.findIndex((row) => row.id === id)
    if (index < 0) return undefined
    if (method === 'DELETE') {
      rows.splice(index, 1)
      return new Response(null, { status: 204 })
    }
    rows[index] = { ...rows[index], ...body }
    return json(200, rows[index])
  }

  return ({ method, path, body }) => {
    const url = new URL(path, 'http://site')
    const at = url.pathname.replace('/api/v1', '')
    if (!at.startsWith('/personal/')) return undefined
    const [name, id, ...rest] = at.replace('/personal/', '').split('/')
    if (name === 'home') return json(200, home())
    if (name === 'errands') {
      if (id === 'assistant-request') return json(200, { text: data.request })
      if (id === 'check') return json(200, data.check)
      if (id === 'batch') {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends an ErrandsCreate
        const { errands } = body as { errands: ErrandCreate[] }
        errands.forEach(create)
        return json(201, { added: errands.length })
      }
      if (!id && method === 'POST') {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends an ErrandCreate
        const one = create(body as ErrandCreate)
        const shown = details(one)
        if (url.searchParams.get('dry_run') !== 'true') return json(201, shown)
        data.errands = data.errands.filter((other) => other !== one)
        return json(200, shown)
      }
      if (!id) {
        return page(listed(url).map(describe), url)
      }
      const one = data.errands.find((errand) => errand.id === id)
      return one
        ? onErrand(one, rest.join('/') || undefined, method, body)
        : error(404, 'errand_not_found')
    }
    if (name === 'labels') {
      if (method === 'GET') {
        return page(
          data.labels
            .map((label) => ({
              ...label,
              open_count: data.errands.filter(
                (one) => one.status === 'open' && one.labels.includes(label.id),
              ).length,
            }))
            .sort((a, b) => a.name.localeCompare(b.name)),
          url,
        )
      }
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a label
      return onRow(data.labels, id, method, body as FakeErrands['labels'][0])
    }
    if (name === 'templates') {
      if (method === 'GET') return page(data.templates, url)
      return onRow<ErrandTemplateResponse>(
        data.templates,
        id,
        method,
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a template
        body as ErrandTemplateSave,
      )
    }
    return undefined
  }
}
