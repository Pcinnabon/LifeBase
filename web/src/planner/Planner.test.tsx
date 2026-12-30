import { onlineManager } from '@tanstack/react-query'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hideToast } from '@/components/toastStore'
import { demoUser, fakeApi, type FakeRoutes } from '@/test/fakeApi'
import {
  demoItem,
  demoPlan,
  demoPlanPerson,
  fakePlans,
  PLAN_TODAY,
  type FakePlan,
} from '@/test/fakePlans'
import { combine } from '@/test/fakePrograms'
import { demoTitle } from '@/test/fakeTitles'
import { demoWatchlist, fakeWatchlists } from '@/test/fakeWatchlists'
import { renderRoute } from '@/test/render'

// The names of days ("today", "tomorrow") go by the clock of the device.
beforeEach(() => {
  vi.useFakeTimers({
    now: new Date(`${PLAN_TODAY}T12:10:00Z`),
    toFake: ['Date'],
  })
})

afterEach(() => {
  vi.useRealTimers()
  onlineManager.setOnline(true)
  for (let id = 0; id < 50; id += 1) hideToast(id)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const member = demoUser({
  // Ten past one there, as in the made-up plan.
  timezone: 'Europe/Berlin',
  enabled_sections: ['watchlist'],
  completed_section_setups: ['watchlist'],
})
const SATURDAY = '2026-12-26'

function open(
  plan: Partial<FakePlan> = {},
  path = '/plan',
  ...others: FakeRoutes[]
) {
  const state = demoPlan(plan)
  const calls = fakeApi(
    member,
    combine(fakePlans(state), ...others, fakeWatchlists([])),
  )
  const events = userEvent.setup()
  const { router } = renderRoute(path)
  return { state, calls, events, router }
}

const card = (name: string | RegExp) => screen.findByRole('button', { name })
const byTitle = (state: FakePlan, title: string) =>
  state.items.find((item) => item.title === title)

/** A computer or a phone, by what `matchMedia` answers about the width. */
function screenIs(wide: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: wide && query.includes('width'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

describe('the day', () => {
  it('shows items, work and free time by the hour', async () => {
    open({
      items: [
        demoItem('Dinner', {
          day: PLAN_TODAY,
          start: '20:00',
          duration_min: 45,
          kind: 'event',
          source_section: 'storage',
        }),
        demoItem('Water the plants', { day: PLAN_TODAY, duration_min: 10 }),
        demoItem('Exercises', {
          day: PLAN_TODAY,
          start: '08:15',
          status: 'done',
        }),
      ],
    })

    const day = await screen.findByRole('heading', { name: 'By the hour' })
    const lines = within(day.closest('section')!).getAllByRole('listitem')
    expect(lines.map(({ textContent }) => textContent)).toEqual([
      '08:15ExercisesErrands · 30 min',
      '10:00Work until 19:00',
      'Now 13:10',
      '19:001 h freePut here: Water the plants',
      '20:00DinnerHome and kitchen · 45 min',
      '20:452 h 15 min free',
    ])
    // An hour and what stands at it; only the line of now has no columns.
    expect(lines.map((line) => line.childElementCount)).toEqual([
      2, 2, 0, 2, 2, 2,
    ])
    expect(lines[2]).toHaveClass('plan-now')
    expect(screen.getAllByText('1 of 3 done')[0]).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Without an hour' }),
    ).toBeInTheDocument()
  })

  it('marks an item done and takes it back', async () => {
    const { state, events } = open({
      items: [demoItem('Dinner', { day: PLAN_TODAY, start: '20:00' })],
    })

    await events.click(await card('Done: Dinner'))
    expect(await screen.findByText('Done')).toBeInTheDocument()
    expect(byTitle(state, 'Dinner')?.status).toBe('done')

    await events.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() =>
      expect(byTitle(state, 'Dinner')?.status).toBe('planned'),
    )
  })

  it('says what comes after a finished item', async () => {
    const { state, events } = open({
      items: [
        demoItem('Groceries', {
          day: PLAN_TODAY,
          start: '19:30',
          source_section: 'storage',
          kind: 'event',
        }),
      ],
      chains: [
        {
          id: 'chain',
          after_section: 'storage',
          after_kind: 'event',
          section: 'expenses',
          title: 'Scan the receipts',
          duration_min: 10,
          enabled: true,
        },
      ],
    })

    await events.click(await card('Done: Groceries'))

    expect(
      await screen.findByText('Done. Next: Scan the receipts'),
    ).toBeInTheDocument()
    expect(await card(/^Scan the receipts/)).toBeInTheDocument()

    await events.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(state.items).toHaveLength(1))
  })

  it('asks about what is over, one item at a time', async () => {
    const { state, events } = open({
      items: [
        demoItem('Fetch the parcel', { day: '2026-12-24', start: '18:30' }),
        demoItem('Call the garage', { day: PLAN_TODAY, start: '12:00' }),
      ],
    })

    const question = await screen.findByRole('heading', {
      name: 'Is it done? Call the garage',
    })
    const block = within(question.closest('section')!)
    expect(
      block.getByText('Today, 12:00 · 1 more after it'),
    ).toBeInTheDocument()
    await events.click(block.getByRole('button', { name: 'Later today' }))

    expect(await screen.findByText('Moved to today, 19:15')).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', {
        name: 'Is it done? Fetch the parcel',
      }),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Tomorrow' }))
    await waitFor(() =>
      expect(byTitle(state, 'Fetch the parcel')?.day).toBe(SATURDAY),
    )
    await waitFor(() =>
      expect(screen.queryByText(/^Is it done/)).not.toBeInTheDocument(),
    )
  })

  it('leaves out what is not needed any more, and says what went wrong', async () => {
    const { state, events } = open({
      items: [
        demoItem('Fetch the parcel', { day: PLAN_TODAY, start: '12:00' }),
      ],
    })

    await events.click(await card('Not needed'))
    expect(await screen.findByText('Not this time')).toBeInTheDocument()
    expect(byTitle(state, 'Fetch the parcel')?.status).toBe('skipped')
    await events.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() =>
      expect(byTitle(state, 'Fetch the parcel')?.status).toBe('planned'),
    )

    // Deleted on another device meanwhile.
    await screen.findByRole('heading', { name: /^Is it done/ })
    state.items.length = 0
    await events.click(await card('Tomorrow'))
    expect(
      await screen.findByText(/^There is no such item in the plan/),
    ).toBeInTheDocument()
  })

  it('keeps the time without the server', async () => {
    const ticks = vi.spyOn(window, 'setInterval')
    let broken = false
    const state = demoPlan({
      items: [demoItem('Tires', { day: PLAN_TODAY, start: '20:00' })],
    })
    fakeApi(
      member,
      combine(
        ({ path }) =>
          broken && path.startsWith('/api/v1/plan/')
            ? new Response(null, { status: 502 })
            : undefined,
        fakePlans(state),
      ),
    )
    renderRoute('/plan')
    expect(await screen.findByText('Now 13:10')).toBeInTheDocument()

    broken = true
    const go = (time: string) => {
      vi.setSystemTime(new Date(time))
      act(() => {
        for (const [tick, wait] of ticks.mock.calls)
          if (wait === 20_000 && typeof tick === 'function') tick()
      })
    }
    go(`${PLAN_TODAY}T12:45:00Z`)
    expect(screen.getByText('Now 13:45')).toBeInTheDocument()
    // The day is over: the saved plan is not of now any more.
    go(`${SATURDAY}T12:45:00Z`)
    expect(screen.queryByText(/^Now /)).not.toBeInTheDocument()
  })

  it('that did not load can be asked for again', async () => {
    let broken = true
    const state = demoPlan({ items: [demoItem('Tires', { day: PLAN_TODAY })] })
    fakeApi(
      member,
      combine(
        ({ path }) =>
          broken && path.startsWith('/api/v1/plan/')
            ? new Response(null, { status: 500 })
            : undefined,
        fakePlans(state),
      ),
    )
    const events = userEvent.setup()
    const { router } = renderRoute('/plan')

    const retry = await card('Try again')
    broken = false
    await events.click(retry)
    expect(await card(/^Tires/)).toBeInTheDocument()

    broken = true
    await router.navigate('/plan/someday')
    const again = await card('Try again')
    broken = false
    await events.click(again)
    expect(
      await screen.findByRole('heading', { name: 'Nothing waits here' }),
    ).toBeInTheDocument()
  })

  it('leads to the section that marks an item done itself', async () => {
    open({
      items: [
        demoItem('Strength', {
          source_section: 'workouts',
          day: PLAN_TODAY,
          start: '19:30',
          fixed_day: true,
          editable: false,
          completion: 'section',
          link: '/workouts',
        }),
      ],
    })

    expect(
      await screen.findByRole('link', { name: 'Open: Strength' }),
    ).toHaveAttribute('href', '/workouts')
    expect(
      screen.queryByRole('button', { name: 'Done: Strength' }),
    ).not.toBeInTheDocument()
  })

  it('puts an item into free time with one tap', async () => {
    const { state, events } = open({ items: [demoItem('Tidy the wardrobe')] })

    await events.click(await card('Put here: Tidy the wardrobe'))

    expect(await screen.findByText('Moved to today, 19:15')).toBeInTheDocument()
    expect(byTitle(state, 'Tidy the wardrobe')).toMatchObject({
      day: PLAN_TODAY,
      start: '19:15',
    })
    await events.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() =>
      expect(byTitle(state, 'Tidy the wardrobe')?.day).toBeNull(),
    )
  })

  it('arranges the day only when the draft is accepted', async () => {
    const { state, events } = open({
      items: [
        demoItem('Plants', { day: PLAN_TODAY, duration_min: 15 }),
        demoItem('Statement', { day: PLAN_TODAY, duration_min: 15 }),
        demoItem('Endless', { day: PLAN_TODAY, duration_min: 700 }),
      ],
    })

    await events.click(await card('Arrange by the hour'))
    const sheet = within(await screen.findByRole('dialog'))
    expect(await sheet.findByText('Did not fit: Endless')).toBeInTheDocument()
    expect(byTitle(state, 'Plants')?.start).toBeNull()
    await events.click(sheet.getByRole('button', { name: /^Statement/ }))
    await events.click(sheet.getByRole('button', { name: 'Accept' }))

    await waitFor(() => expect(byTitle(state, 'Plants')?.start).toBe('19:15'))
    expect(byTitle(state, 'Statement')?.start).toBeNull()
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
  })

  it('asks before it closes an errand with an unfinished checklist', async () => {
    const { state, events } = open({
      items: [
        demoItem('Pack', {
          day: PLAN_TODAY,
          checklist_done: 2,
          checklist_total: 5,
        }),
      ],
    })

    expect(await card(/^Pack.*30 min · 2 of 5 steps$/)).toBeInTheDocument()
    await events.click(await card('Done: Pack'))
    const question = within(await screen.findByRole('alertdialog'))
    expect(
      question.getByText('3 steps of the checklist are left.'),
    ).toBeInTheDocument()
    await events.click(question.getByRole('button', { name: 'Cancel' }))
    expect(byTitle(state, 'Pack')?.status).toBe('planned')

    // The same from its sheet.
    await events.click(await card(/^Pack/))
    const sheet = within(await screen.findByRole('dialog'))
    await events.click(sheet.getByRole('button', { name: 'Done' }))
    await events.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Done anyway',
      }),
    )
    await waitFor(() => expect(byTitle(state, 'Pack')?.status).toBe('done'))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('names the hour of the last day', async () => {
    open({
      items: [
        demoItem('Form', {
          day: PLAN_TODAY,
          due_day: SATURDAY,
          due_time: '18:00',
        }),
      ],
    })
    expect(await card(/^Form.*due tomorrow, 18:00$/)).toBeInTheDocument()
  })

  it('goes to another day of the week and back', async () => {
    const { events, router } = open({
      items: [demoItem('Tires', { day: SATURDAY, start: '12:00' })],
    })

    await events.click(
      (await screen.findAllByRole('link', { name: 'December 26' }))[0],
    )
    expect(router.state.location.search).toBe(`?day=${SATURDAY}`)
    expect(await card(/^Tires/)).toBeInTheDocument()
    await events.click(
      screen.getAllByRole('link', { name: 'Back to today' })[0],
    )
    expect(await screen.findByText('Now 13:10')).toBeInTheDocument()
  })
})

describe('one item', () => {
  const alex = demoPlanPerson('Alex', 'alex_demo')
  const people = [alex]

  it('gets a step for another person, due before it starts', async () => {
    const { state, events } = open({
      people,
      items: [demoItem('Dinner', { day: PLAN_TODAY, start: '20:00' })],
    })

    await events.click(await card(/^Dinner/))
    const sheet = within(await screen.findByRole('dialog'))
    await events.click(
      sheet.getByRole('button', { name: 'Add a step before it' }),
    )
    await events.click(sheet.getByRole('button', { name: 'Add the step' }))
    expect(sheet.getByText('Say what to do')).toBeInTheDocument()
    await events.type(
      sheet.getByLabelText('What has to be done first'),
      'Buy cream',
    )
    await events.click(sheet.getByRole('button', { name: 'Alex' }))
    await events.click(sheet.getByRole('button', { name: 'Add the step' }))

    expect(await sheet.findByText('Alex · to do')).toBeInTheDocument()
    expect(byTitle(state, 'Buy cream')).toMatchObject({
      handover: 'given',
      due_before_min: 60,
    })
    await events.click(sheet.getByRole('button', { name: 'Close' }))
    expect(await card(/Dinner.*waits for: Buy cream/)).toBeInTheDocument()
    expect(
      await card(/Buy cream.*done by Alex.*until 19:00/),
    ).toBeInTheDocument()
  })

  it('is handed to a person and shown apart', async () => {
    const { state, events } = open({
      people,
      items: [demoItem('Dinner', { day: PLAN_TODAY, start: '20:00' })],
    })

    await events.click(await card(/^Dinner/))
    const sheet = within(await screen.findByRole('dialog'))
    await events.click(sheet.getByRole('button', { name: /^Who does it/ }))
    await events.click(sheet.getByRole('button', { name: 'Alex' }))

    expect(
      await screen.findByRole('heading', { name: 'Done by others' }),
    ).toBeInTheDocument()
    expect(byTitle(state, 'Dinner')?.assignee?.display_name).toBe('Alex')
    // Whoever does it marks it.
    await events.click(await card(/^Dinner/))
    const away = within(await screen.findByRole('dialog'))
    expect(away.getByRole('button', { name: 'Tomorrow' })).toBeInTheDocument()
    expect(away.queryByRole('button', { name: 'Done' })).toBeNull()
    expect(away.queryByRole('button', { name: 'Not this time' })).toBeNull()
  })

  it('of another person can be taken or given back', async () => {
    const { calls, events } = open({
      items: [
        demoItem('Buy cream', {
          day: PLAN_TODAY,
          mine: false,
          owner: alex,
          handover: 'given',
          editable: false,
        }),
      ],
    })

    await events.click(await card(/^Buy cream.*from Alex/))
    let sheet = within(await screen.findByRole('dialog'))
    expect(
      sheet.queryByRole('button', { name: 'Tomorrow' }),
    ).not.toBeInTheDocument()
    await events.click(sheet.getByRole('button', { name: 'I will do it' }))
    expect(await screen.findByText('It is yours now')).toBeInTheDocument()

    await events.click(await card(/^Buy cream/))
    sheet = within(await screen.findByRole('dialog'))
    await events.click(sheet.getByRole('button', { name: 'I cannot do it' }))
    await events.type(sheet.getByLabelText('Why (optional)'), 'At work')
    await events.click(sheet.getByRole('button', { name: 'Give it back' }))

    expect(await screen.findByText('Given back')).toBeInTheDocument()
    expect(calls.map(({ body }) => body)).toContainEqual({
      take: false,
      note: 'At work',
    })
    await waitFor(() =>
      expect(screen.queryByText('Buy cream')).not.toBeInTheDocument(),
    )
  })

  it('can wait for some day, be skipped or deleted', async () => {
    const { state, events } = open({
      items: ['Wardrobe', 'Garage', 'Attic'].map((title) =>
        demoItem(title, { day: PLAN_TODAY }),
      ),
    })
    const press = async (title: string, name: string) => {
      await events.click(await card(new RegExp(`^${title}`)))
      const sheet = within(await screen.findByRole('dialog'))
      await events.click(sheet.getByRole('button', { name }))
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      )
    }

    await press('Wardrobe', 'Some day')
    await press('Garage', 'Not this time')
    await press('Attic', 'Delete')

    expect(byTitle(state, 'Wardrobe')?.day).toBeNull()
    expect(byTitle(state, 'Garage')?.status).toBe('skipped')
    expect(byTitle(state, 'Attic')).toBeUndefined()
  })

  it('from Errands only leaves the plan, and one that repeats keeps a day', async () => {
    const { events } = open({
      items: [
        demoItem('Flowers', {
          day: PLAN_TODAY,
          kind: 'routine',
          created_by: 'section',
          link: '/personal/errands/1',
        }),
      ],
    })

    await events.click(await card(/^Flowers.*Errands/))
    const sheet = within(await screen.findByRole('dialog'))
    expect(
      sheet.getByRole('button', { name: 'Take off the plan' }),
    ).toBeInTheDocument()
    expect(sheet.queryByRole('button', { name: 'Some day' })).toBeNull()
    expect(
      sheet.getByRole('link', { name: 'Open in “Errands”' }),
    ).toHaveAttribute('href', '/personal/errands/1')
  })
})

describe('adding and changing', () => {
  it('adds an errand at any hour, the night too', async () => {
    const { state, events, router } = open({}, `/plan/add?day=${PLAN_TODAY}`)

    await events.click(await card('Add to the plan'))
    expect(screen.getByText('Say what to do')).toBeInTheDocument()
    await events.type(screen.getByLabelText('What to do'), 'Meet the train')
    await events.type(screen.getByLabelText('Hour'), '03:30')
    await events.click(screen.getByRole('button', { name: 'Event' }))
    await events.click(screen.getByRole('button', { name: '1 h' }))
    await events.click(screen.getByRole('button', { name: 'Add to the plan' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/plan'))
    expect(byTitle(state, 'Meet the train')).toMatchObject({
      kind: 'event',
      day: PLAN_TODAY,
      start: '03:30',
      duration_min: 60,
    })
  })

  it('says where a free item fits best', async () => {
    const { state, events } = open({}, '/plan/add')

    await events.type(await screen.findByLabelText('What to do'), 'Parcel')
    await events.type(screen.getByLabelText('Note'), 'Take the passport')
    await events.click(screen.getByRole('button', { name: 'Evening' }))
    await events.click(screen.getByRole('button', { name: 'Important' }))
    await events.click(screen.getByRole('button', { name: 'In the city' }))
    await events.type(screen.getByLabelText('Not later than'), SATURDAY)
    await events.click(screen.getByRole('button', { name: 'Add to the plan' }))

    await waitFor(() =>
      expect(byTitle(state, 'Parcel')).toMatchObject({
        note: 'Take the passport',
        window: 'evening',
        importance: 'high',
        place: 'city',
        day: null,
        due_day: SATURDAY,
      }),
    )
  })

  it('needs a day for an hour', async () => {
    const { calls, events } = open({}, '/plan/add')

    await events.type(await screen.findByLabelText('What to do'), 'Call')
    await events.type(screen.getByLabelText('Hour'), '12:00')
    await events.click(screen.getByRole('button', { name: 'Add to the plan' }))

    expect(screen.getByText('An hour needs a day')).toBeInTheDocument()
    expect(calls.some(({ method }) => method === 'POST')).toBe(false)
  })

  it('puts a movie of a watchlist into the evening', async () => {
    const list = demoWatchlist('Weekend')
    const film = demoTitle(list.id, 'Rivers')
    const { state, events } = open(
      { titles: { [film.id]: 'Rivers' } },
      `/plan/add?day=${PLAN_TODAY}`,
      fakeWatchlists([list], { titles: [film] }),
    )

    await events.click(await card('A movie'))
    const search = await screen.findByRole('searchbox', {
      name: 'Find a title',
    })
    await events.type(search, 'nothing like it')
    expect(await screen.findByText(/^Nothing found among/)).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Clear' }))
    expect(search).toHaveValue('')
    await events.click(await screen.findByText('Rivers'))
    await events.click(screen.getByRole('button', { name: 'Add to the plan' }))

    await waitFor(() =>
      expect(byTitle(state, 'Rivers')).toMatchObject({
        source_section: 'watchlist',
        day: PLAN_TODAY,
        start: '21:00',
      }),
    )
  })

  it('puts a movie of another watchlist on any day and hour', async () => {
    const lists = [demoWatchlist('Weekend'), demoWatchlist('Family')]
    const film = demoTitle(lists[1].id, 'Hills')
    const { state, events } = open(
      { titles: { [film.id]: 'Hills' } },
      '/plan/add?what=film',
      fakeWatchlists(lists, { titles: [film] }),
    )

    await events.click(await card('A movie'))
    await events.click(await screen.findByRole('button', { name: 'Family' }))
    await events.click(await screen.findByText('Hills'))
    const day = screen.getByLabelText('Day')
    await events.clear(day)
    await events.type(day, SATURDAY)
    const hour = screen.getByLabelText('Hour')
    await events.clear(hour)
    await events.type(hour, '19:30')
    await events.click(screen.getByRole('button', { name: 'Add to the plan' }))

    await waitFor(() =>
      expect(byTitle(state, 'Hills')).toMatchObject({
        day: SATURDAY,
        start: '19:30',
      }),
    )
  })

  it('changes only the time of an item of another section', async () => {
    const workout = demoItem('Strength', {
      source_section: 'workouts',
      day: PLAN_TODAY,
      start: '19:30',
      fixed_day: true,
      editable: false,
      completion: 'section',
    })
    const { calls, events, router } = open(
      { items: [workout] },
      `/plan/items/${workout.id}`,
    )

    expect(
      await screen.findByRole('heading', { name: 'Strength' }),
    ).toBeInTheDocument()
    const hour = await screen.findByLabelText('Hour')
    expect(screen.queryByLabelText('What to do')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Day')).not.toBeInTheDocument()
    await events.clear(hour)
    await events.type(hour, '20:30')
    await events.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/plan'))
    expect(workout.start).toBe('20:30')
    const sent = calls.find(({ method }) => method === 'PATCH')?.body
    expect(sent).not.toHaveProperty('title')
    expect(sent).not.toHaveProperty('day')
  })
})

describe('the calendar', () => {
  const items = [
    demoItem('Tires', { day: SATURDAY, start: '12:00', duration_min: 60 }),
    demoItem('Lunch', { day: SATURDAY, start: '12:30' }),
    demoItem('Night train', { day: SATURDAY, start: '02:00' }),
    demoItem('Plants', { day: SATURDAY }),
  ]

  it('shows a month and the chosen day', async () => {
    const { events, router } = open({ items }, '/plan/calendar')

    await events.click(
      await screen.findByRole('link', { name: 'December 26, 4 items' }),
    )
    expect(await card(/^Tires/)).toBeInTheDocument()
    await events.click(screen.getByRole('link', { name: 'The next month' }))
    expect(
      await screen.findByRole('heading', { name: 'January 2027' }),
    ).toBeInTheDocument()
    expect(router.state.location.search).toContain('day=2027-01-01')
  })

  it('lists the days of a week on a phone', async () => {
    screenIs(false)
    open({ items }, `/plan/calendar?view=week&day=${PLAN_TODAY}`)

    expect(await card(/^Tires/)).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Open the day' })).toHaveLength(
      7,
    )
  })

  it('shows a week by the hour on a computer', async () => {
    screenIs(true)
    const { events } = open(
      { items },
      `/plan/calendar?view=week&day=${PLAN_TODAY}`,
    )

    const lane = within(
      await screen.findByRole('group', { name: 'By the hour, December 26' }),
    )
    // The night is shown because something stands there.
    expect(lane.getByRole('button', { name: /Night train/ })).toHaveStyle({
      top: '0px',
    })
    expect(lane.queryByRole('button', { name: /Plants/ })).toBeNull()
    // Two at the same hour share it.
    expect(lane.getByRole('button', { name: /Tires/ })).toHaveStyle({
      left: '0%',
      width: '50%',
    })
    expect(lane.getByRole('button', { name: /Lunch/ })).toHaveStyle({
      left: '50%',
      width: '50%',
    })
    await events.click(lane.getByRole('button', { name: /Tires/ }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })
})

describe('some day', () => {
  it('lists what has no day', async () => {
    const { events } = open({ items: [demoItem('Wardrobe')] }, '/plan/someday')

    await events.click(await card(/^Wardrobe/))
    const sheet = within(await screen.findByRole('dialog'))
    expect(sheet.getByText('Wardrobe')).toBeInTheDocument()
    await events.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    await events.click(await card('Done: Wardrobe'))
    expect(
      await screen.findByRole('heading', { name: 'Nothing waits here' }),
    ).toBeInTheDocument()
  })
})

describe('the settings', () => {
  it('save the hours, midnight included', async () => {
    const { state, events } = open({}, '/plan/settings')

    const [end] = await screen.findAllByLabelText('until')
    await events.clear(end)
    await events.type(end, '00:00')
    await events.click(screen.getByRole('button', { name: 'Sat' }))
    await events.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('The hours are saved')).toBeInTheDocument()
    expect(state.hours.day_end).toBe('24:00')
    expect(state.hours.work_days).toContain(6)

    const [begin] = screen.getAllByLabelText('Work from')
    await events.clear(begin)
    await events.type(begin, '20:00')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The end has to be later than the start',
    )
  })

  it('keep what follows what', async () => {
    const { state, events } = open({}, '/plan/settings')

    await events.click(await card('Add a pair'))
    let sheet = within(await screen.findByRole('dialog'))
    await events.selectOptions(
      sheet.getByLabelText('When this is done'),
      'Home and kitchen',
    )
    await events.type(sheet.getByLabelText('Then do'), 'Scan the receipts')
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await events.click(
      await screen.findByRole('switch', { name: 'Use it: Scan the receipts' }),
    )
    await waitFor(() => expect(state.chains[0].enabled).toBe(false))

    await events.click(await card(/^Scan the receipts/))
    sheet = within(await screen.findByRole('dialog'))
    await events.click(sheet.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(state.chains).toEqual([]))
  })

  it('list the friends who can help', async () => {
    const { state } = open(
      { people: [demoPlanPerson('Alex', 'alex_demo')] },
      '/plan/settings',
    )
    expect(state.people).toHaveLength(1)
    expect(await screen.findByText('@alex_demo')).toBeInTheDocument()
  })
})
