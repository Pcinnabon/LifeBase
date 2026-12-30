import type {
  PlanAnswer,
  PlanArrangement,
  PlanCalendar,
  PlanChainPut,
  PlanChainResponse,
  PlanDayResponse,
  PlanDraft,
  PlanGap,
  PlanHours,
  PlanItemCreate,
  PlanItemResponse,
  PlanItemUpdate,
  PlanPersonBrief,
  PlanPostpone,
  PlanStep,
  PlanSuggestionResponse,
  PlanTitleAdd,
} from '@/api/generated'
import { clockText, minutesOf } from '@/planner/clock'
import { addDays, isoWeekday } from '@/workouts/calendarDates'
import { json, type FakeRoutes } from './fakeApi'

/** The member's today in the fake API, a Friday, and the time of day. */
export const PLAN_TODAY = '2026-12-25'
export const PLAN_NOW = '13:10'

export const PLAN_HOURS: PlanHours = {
  day_start: '08:00',
  day_end: '23:00',
  work_start: '10:00',
  work_end: '19:00',
  work_days: [1, 2, 3, 4, 5],
}

export interface FakePlan {
  today: string
  now: () => string
  hours: PlanHours
  items: PlanItemResponse[]
  suggestions: PlanSuggestionResponse[]
  chains: PlanChainResponse[]
  /** Friends of the member. */
  people: PlanPersonBrief[]
  /** Titles that can be planned, by id. */
  titles: Record<string, string>
}

let nextId = 0
const newId = (group: string) => {
  nextId += 1
  return `00000000-0000-4000-${group}-${String(nextId).padStart(12, '0')}`
}

export function demoPlanPerson(
  display_name: string,
  username: string,
): PlanPersonBrief {
  return {
    user_id: newId('a800'),
    display_name,
    username,
    default_avatar: null,
    avatar_url: null,
  }
}

/** A made-up item; without changes, an errand for some day. */
export function demoItem(
  title: string,
  changes: Partial<PlanItemResponse> = {},
): PlanItemResponse {
  const id = newId('a000')
  return {
    id,
    source_section: 'personal',
    source_ref: id,
    kind: 'task',
    title,
    note: '',
    status: 'planned',
    day: null,
    start: null,
    start_at: null,
    duration_min: 30,
    window: 'any',
    importance: 'normal',
    place: 'any',
    due_day: null,
    due_time: null,
    due_before_min: null,
    fixed_day: false,
    completion: 'plan',
    link: null,
    created_by: 'member',
    editable: true,
    mine: true,
    owner: null,
    assignee: null,
    handover: null,
    handover_note: '',
    parent_id: null,
    steps: [],
    waits_for: 0,
    ...changes,
  }
}

export function demoSuggestion(
  title: string,
  changes: Partial<PlanSuggestionResponse> = {},
): PlanSuggestionResponse {
  return {
    id: newId('a400'),
    source_section: 'storage',
    kind: 'event',
    title,
    note: '',
    day: null,
    start: null,
    duration_min: 45,
    place: 'city',
    ...changes,
  }
}

export function demoPlan(changes: Partial<FakePlan> = {}): FakePlan {
  return {
    today: PLAN_TODAY,
    now: () => PLAN_NOW,
    hours: PLAN_HOURS,
    items: [],
    suggestions: [],
    chains: [],
    people: [],
    titles: {},
    ...changes,
  }
}

const page = (items: unknown[]) =>
  json(200, { items, total: items.length, limit: 100, offset: 0 })
const error = (status: number, code: string) =>
  json(status, { error: { code } })

/** The plan in memory, answering as the API does. */
export function fakePlans(plan: FakePlan): FakeRoutes {
  const length = (item: PlanItemResponse) =>
    item.kind === 'reminder' ? 0 : item.duration_min
  const isOver = (item: PlanItemResponse) => {
    if (item.day === null) return false
    if (item.day !== plan.today) return item.day < plan.today
    return (
      item.start !== null &&
      minutesOf(item.start) + length(item) <= minutesOf(plan.now())
    )
  }
  /** Steps are read from their own items, so they are always as those are now. */
  const shown = (item: PlanItemResponse): PlanItemResponse => {
    const steps = plan.items
      .filter(({ parent_id }) => parent_id === item.id)
      .map((step): PlanStep => ({
        id: step.id,
        title: step.title,
        status: step.status,
        source_section: step.source_section,
        assignee: step.assignee,
        handover: step.handover,
        handover_note: step.handover_note,
      }))
    const parent = plan.items.find(({ id }) => id === item.parent_id)
    return {
      ...item,
      steps,
      waits_for: steps.filter(({ status }) => status === 'planned').length,
      due_time:
        parent?.start && item.due_before_min !== null
          ? clockText(minutesOf(parent.start) - item.due_before_min)
          : item.due_time,
    }
  }
  const isHanded = (item: PlanItemResponse) =>
    item.mine && item.assignee !== null && item.handover !== 'declined'
  const byHour = (a: PlanItemResponse, b: PlanItemResponse) =>
    (a.start ?? '99').localeCompare(b.start ?? '99')
  const of = (day: string) =>
    plan.items
      .filter((item) => item.day === day && !isHanded(item))
      .toSorted(byHour)
      .map(shown)
  const someday = () =>
    plan.items.filter(
      (item) =>
        item.day === null && item.status === 'planned' && !isHanded(item),
    )

  const workOf = (day: string) =>
    plan.hours.work_days.includes(isoWeekday(day))
      ? { start: plan.hours.work_start, end: plan.hours.work_end }
      : null
  type Span = [from: number, to: number]
  const busyOf = (day: string, without?: string): Span[] => {
    const work = workOf(day)
    return [
      ...of(day).flatMap((item): Span[] =>
        item.start &&
        item.status === 'planned' &&
        item.kind !== 'reminder' &&
        item.id !== without
          ? [[minutesOf(item.start), minutesOf(item.start) + item.duration_min]]
          : [],
      ),
      ...(work ? [[minutesOf(work.start), minutesOf(work.end)] as Span] : []),
    ]
  }
  const freeOf = (busy: Span[], first: number, last: number): Span[] => {
    const free: Span[] = []
    let at = first
    for (const [from, to] of busy.toSorted((a, b) => a[0] - b[0])) {
      if (to <= at || from >= last) continue
      if (from > at) free.push([at, from])
      at = to
    }
    if (at < last) free.push([at, last])
    return free
  }
  /** Ten minutes between two things, a round quarter to begin with. */
  const slotIn = (
    { duration_min, window }: PlanItemResponse,
    busy: Span[],
    [first, last]: Span,
  ): number | null => {
    const [opens, closes] = {
      any: [0, 1440],
      morning: [0, 720],
      day: [720, 1080],
      evening: [1080, 1440],
    }[window]
    for (const [from, to] of freeOf(busy, first, last)) {
      const after = busy.some(([, end]) => end === from) ? 10 : 0
      const before = busy.some(([begin]) => begin === to) ? 10 : 0
      const start = Math.ceil(Math.max(from + after, opens) / 15) * 15
      if (start + duration_min <= Math.min(to - before, closes)) return start
    }
    return null
  }
  /** The usual hours, the late evening, any hour. */
  const rangesOf = (day: string): Span[] => {
    const now = day === plan.today ? minutesOf(plan.now()) : 0
    const opens = Math.max(now, minutesOf(plan.hours.day_start))
    const ranges: Span[] = [
      [opens, minutesOf(plan.hours.day_end)],
      [opens, 1440],
      [now, 1440],
    ]
    return ranges.filter(([from, to]) => from < to)
  }
  const roomFor = (item: PlanItemResponse, busy: Span[], day: string) => {
    for (const range of rangesOf(day)) {
      const start = slotIn(item, busy, range)
      if (start !== null) return start
    }
    return null
  }

  const gapsOf = (day: string): PlanGap[] => {
    if (day < plan.today) return []
    const now = day === plan.today ? minutesOf(plan.now()) : 0
    const first = Math.max(now, minutesOf(plan.hours.day_start))
    const busy = busyOf(day)
    const waiting = [
      ...of(day).filter(
        ({ start, status, mine }) =>
          start === null && status === 'planned' && mine,
      ),
      ...someday(),
    ]
    return freeOf(busy, first, minutesOf(plan.hours.day_end))
      .filter(([from, to]) => to - from >= 15)
      .map((span) => {
        const index = waiting.findIndex(
          (item) => slotIn(item, busy, span) !== null,
        )
        const [fits] = index < 0 ? [] : waiting.splice(index, 1)
        const at = fits ? slotIn(fits, busy, span) : null
        return {
          start: clockText(span[0]),
          end: clockText(span[1]),
          minutes: span[1] - span[0],
          fits_id: fits?.id ?? null,
          fits_title: fits?.title ?? null,
          fits_start: at === null ? null : clockText(at),
        }
      })
  }
  const dayOf = (day: string): PlanDayResponse => {
    const items = of(day)
    const counted = items.filter(({ status }) => status !== 'skipped')
    const isToday = day === plan.today
    return {
      day,
      today: plan.today,
      now: isToday ? plan.now() : null,
      hours: plan.hours,
      work: workOf(day),
      timed: items.filter(({ start }) => start !== null),
      untimed: items.filter(({ start }) => start === null),
      gaps: gapsOf(day),
      questions: isToday
        ? plan.items
            .filter(
              (item) =>
                item.status === 'planned' &&
                item.kind !== 'work' &&
                !isHanded(item) &&
                isOver(item),
            )
            .toSorted((a, b) =>
              `${b.day} ${b.start}`.localeCompare(`${a.day} ${a.start}`),
            )
            .map(shown)
        : [],
      suggestions: day >= plan.today ? plan.suggestions : [],
      handed: plan.items
        .filter((item) => item.day === day && isHanded(item))
        .map(shown),
      done: counted.filter(({ status }) => status === 'done').length,
      total: counted.length,
    }
  }
  const draftOf = (day: string): PlanDraft => {
    const busy = busyOf(day)
    const placed: PlanDraft['placed'] = []
    const left: PlanItemResponse[] = []
    const waiting = [
      ...of(day).filter(
        ({ start, status, mine }) =>
          start === null && status === 'planned' && mine,
      ),
      ...someday().filter(
        ({ importance, due_day }) =>
          importance === 'high' ||
          (due_day !== null && due_day <= addDays(day, 2)),
      ),
    ]
    for (const item of waiting) {
      const start = roomFor(item, busy, day)
      if (start === null) left.push(item)
      else {
        busy.push([start, start + item.duration_min])
        placed.push({ item: shown(item), start: clockText(start) })
      }
    }
    placed.sort((a, b) => a.start.localeCompare(b.start))
    return { day, placed, left }
  }

  const personOf = (id: string | null | undefined) =>
    plan.people.find(({ user_id }) => user_id === id) ?? null
  const add = (item: PlanItemResponse) => {
    plan.items.push(item)
    return item
  }
  const finish = (item: PlanItemResponse) => {
    item.status = 'done'
    const started = plan.chains
      .filter(
        (chain) =>
          chain.enabled !== false &&
          chain.after_section === item.source_section &&
          (!chain.after_kind || chain.after_kind === item.kind),
      )
      .map((chain) =>
        add(
          demoItem(chain.title, {
            source_section: chain.section,
            source_ref: `chain:${chain.id}:${item.id}`,
            note: item.title,
            day: plan.today,
            duration_min: chain.duration_min ?? 15,
            created_by: 'section',
            editable: false,
          }),
        ),
      )
    return json(200, { item: shown(item), started })
  }

  /** What is done with one item; undefined for a path that is not one of these. */
  const act = (
    item: PlanItemResponse,
    action: string | undefined,
    method: string,
    body: unknown,
  ): Response | undefined => {
    if (action === 'done') {
      return item.completion === 'section'
        ? error(409, 'plan_done_in_section')
        : finish(item)
    }
    if (action === 'reopen') {
      const started = plan.items.filter(
        ({ source_ref, status }) =>
          source_ref?.endsWith(`:${item.id}`) && status === 'planned',
      )
      for (const one of started) plan.items.splice(plan.items.indexOf(one), 1)
      item.status = 'planned'
    } else if (action === 'skip') {
      item.status = 'skipped'
    } else if (action === 'postpone') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a PlanPostpone
      const { to } = body as PlanPostpone
      if (to === 'someday') Object.assign(item, { day: null, start: null })
      else if (to === 'tomorrow') item.day = addDays(plan.today, 1)
      else {
        const busy = busyOf(plan.today, item.id)
        const start =
          roomFor(item, busy, plan.today) ??
          roomFor({ ...item, window: 'any' }, busy, plan.today)
        if (start === null) return error(409, 'plan_no_free_time')
        Object.assign(item, { day: plan.today, start: clockText(start) })
      }
    } else if (action === 'answer') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a PlanAnswer
      const { take } = body as PlanAnswer
      item.handover = take ? 'taken' : 'declined'
      // Back to its owner: it is no longer in this plan.
      if (!take) plan.items.splice(plan.items.indexOf(item), 1)
    } else if (action) {
      return undefined
    } else if (method === 'PATCH') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a PlanItemUpdate
      const { assignee_id, ...changes } = body as PlanItemUpdate
      Object.assign(item, changes)
      if (item.day === null) item.start = null
      if (assignee_id !== undefined) {
        item.assignee = personOf(assignee_id)
        item.handover = item.assignee ? 'given' : null
      }
    } else if (method === 'DELETE') {
      const gone = plan.items.filter(
        ({ id, parent_id }) => id === item.id || parent_id === item.id,
      )
      for (const one of gone) plan.items.splice(plan.items.indexOf(one), 1)
      return new Response(null, { status: 204 })
    }
    return json(200, shown(item))
  }

  return ({ method, path, body }) => {
    const url = new URL(path, 'http://site')
    if (!url.pathname.startsWith('/api/v1/plan/')) return undefined
    const [what, id, action] = url.pathname
      .slice('/api/v1/plan/'.length)
      .split('/')
    const asked = (name: string) => url.searchParams.get(name) ?? plan.today
    if (what === 'day') {
      if (!id) return json(200, dayOf(asked('day')))
      if (action === 'draft') return json(200, draftOf(id))
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a PlanArrangement
      for (const { item_id, start } of (body as PlanArrangement).placed) {
        const item = plan.items.find((one) => one.id === item_id)
        if (item) Object.assign(item, { day: id, start })
      }
      return json(200, dayOf(id))
    }
    if (what === 'calendar') {
      const days: PlanCalendar['days'] = []
      for (let day = asked('from'); day <= asked('to'); day = addDays(day, 1)) {
        days.push({ day, items: of(day) })
      }
      return json(200, { today: plan.today, hours: plan.hours, days })
    }
    if (what === 'items' && !id) {
      if (method === 'GET') return page(someday().map(shown))
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a PlanItemCreate
      const { title, assignee_id, ...values } = body as PlanItemCreate
      const parent = plan.items.find((one) => one.id === values.parent_id)
      const assignee = personOf(assignee_id)
      const item = add(
        demoItem(title, {
          ...values,
          day: values.day ?? parent?.day ?? null,
          assignee,
          handover: assignee ? 'given' : null,
        }),
      )
      return json(201, shown(item))
    }
    if (what === 'items') {
      const item = plan.items.find((one) => one.id === id)
      return item
        ? act(item, action, method, body)
        : error(404, 'plan_item_not_found')
    }
    if (what === 'titles') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a PlanTitleAdd
      const { title_id, day, start } = body as PlanTitleAdd
      const title = plan.titles[title_id]
      if (!title) return error(404, 'title_not_found')
      const item = demoItem(title, {
        source_section: 'watchlist',
        source_ref: `title:${title_id}`,
        kind: 'event',
        day,
        start,
        duration_min: 120,
        place: 'home',
        link: '/watchlist',
        editable: false,
      })
      return json(201, add(item))
    }
    if (what === 'suggestions') {
      const index = plan.suggestions.findIndex((one) => one.id === id)
      if (index < 0) return error(404, 'plan_suggestion_not_found')
      const [offer] = plan.suggestions.splice(index, 1)
      if (action === 'reject') return new Response(null, { status: 204 })
      const { title, note, kind, day, start } = offer
      return json(
        200,
        add(
          demoItem(title, {
            source_section: offer.source_section,
            note,
            kind,
            day,
            start,
            duration_min: offer.duration_min,
            place: offer.place,
            created_by: 'section',
            editable: false,
          }),
        ),
      )
    }
    if (what === 'hours') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends PlanHours
      if (method === 'PUT') plan.hours = body as PlanHours
      return json(200, plan.hours)
    }
    if (what === 'chains') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a PlanChainPut
      const values = body as PlanChainPut
      if (method === 'GET') return page(plan.chains)
      if (method === 'POST') {
        const chain = { ...values, id: newId('a200') }
        plan.chains.push(chain)
        return json(201, chain)
      }
      const index = plan.chains.findIndex((one) => one.id === id)
      if (method === 'DELETE') {
        plan.chains.splice(index, 1)
        return new Response(null, { status: 204 })
      }
      plan.chains[index] = { ...values, id }
      return json(200, plan.chains[index])
    }
    if (what === 'people') return page(plan.people)
    return undefined
  }
}
