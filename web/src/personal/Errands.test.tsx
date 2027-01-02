import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { chooseTime } from '@/test/chooseTime'
import { demoUser, fakeApi, json } from '@/test/fakeApi'
import {
  ERRANDS_TODAY,
  fakeErrand,
  fakeErrands,
  noErrands,
  type FakeErrands,
} from '@/test/fakeErrands'
import { fakeFriend, fakeFriends, noFriends } from '@/test/fakeFriends'
import { combine } from '@/test/fakePrograms'
import { demoReminder, demoWaiting, fakeReminders } from '@/test/fakeReminders'
import { renderRoute } from '@/test/render'

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date(`${ERRANDS_TODAY}T09:00`),
  })
})

afterEach(async () => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await i18n.changeLanguage('en')
})

const member = demoUser({
  enabled_sections: ['personal'],
  completed_section_setups: ['personal'],
})
const kate = fakeFriend('Kate')
const HOME = {
  id: 'home',
  name: 'Home',
  icon: 'home',
} as const
const CAR = { id: 'car', name: 'Car', icon: 'car' } as const

function open(
  path = '/personal',
  changes: Partial<FakeErrands> = {},
  { alone = false, wide = false } = {},
) {
  const data = noErrands({
    friends: alone ? [] : [kate],
    labels: [HOME, CAR],
    ...changes,
  })
  const calls = fakeApi(
    member,
    combine(
      fakeErrands(data),
      fakeFriends(noFriends({ friends: data.friends })),
    ),
  )
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: wide && query.includes('min-width'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  const events = userEvent.setup()
  const { router } = renderRoute(path)
  return { data, calls, events, router }
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const findButton = (name: string | RegExp) =>
  screen.findByRole('button', { name })
const link = (name: string | RegExp) => screen.findByRole('link', { name })
const sent = (calls: ReturnType<typeof fakeApi>) =>
  calls
    .filter(({ method, path }) => method !== 'GET' && !path.includes('dry_run'))
    .map(({ method, path, body }) => ({
      call: `${method} ${path.replace('/api/v1/personal', '')}`,
      body,
    }))

describe('the first page', () => {
  const errands = () => [
    fakeErrand({ title: 'Meters', date: '2026-03-01', importance: 'high' }),
    fakeErrand({
      title: 'Doctor',
      date: ERRANDS_TODAY,
      time: '15:00',
      labels: ['home', 'car'],
    }),
    fakeErrand({
      title: 'Insurance',
      date: '2026-03-08',
      deadline: true,
      labels: ['car'],
    }),
    fakeErrand({ title: 'Passport', date: '2026-05-01' }),
    fakeErrand({ title: 'Shelf' }),
    fakeErrand({
      title: 'Cake',
      date: '2026-03-05',
      person: kate.id,
      labels: ['home'],
    }),
    fakeErrand({ title: 'Tap', owner: kate.id, person: 'me' }),
  ]

  it('says how much there is by day, with friends and by label', async () => {
    const { events } = open('/personal', { errands: errands() })
    expect(await link(/^Today.*1 not done in time.*2$/)).toBeInTheDocument()
    expect(await link(/^Plans.*next tomorrow.*3$/)).toBeInTheDocument()
    expect(
      await link(/^With friends.*Kate waits for an answer.*2$/),
    ).toBeInTheDocument()
    expect(await link(/^Home.*2$/)).toBeInTheDocument()
    expect(await link(/^No label.*3$/)).toBeInTheDocument()
    await events.click(await link(/^Car.*2$/))
    expect(
      await screen.findByRole('heading', { name: 'Car' }),
    ).toBeInTheDocument()
    expect(await link(/^Insurance.*the last day.*Sun$/)).toBeInTheDocument()
    expect(await link('Errand')).toHaveAttribute(
      'href',
      '/personal/new?label=car',
    )
  })

  it('shows today with what is late over it', async () => {
    open('/personal/today', { errands: errands() })
    expect(
      await screen.findByRole('heading', { name: 'Not done in time' }),
    ).toBeInTheDocument()
    expect(await link(/^Meters.*was due March 1$/)).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: 'High importance' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Wednesday, March 4' }),
    ).toBeInTheDocument()
    expect(await link(/^Doctor.*Car, Home.*15:00$/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Tap/ })).toBeNull()
  })

  it('has no tick for what only takes up its hours', async () => {
    const hours = { date: ERRANDS_TODAY, time: '10:00', end: '19:00' }
    open('/personal/today', {
      errands: [
        fakeErrand({ title: 'Work', busy: true, ...hours }),
        fakeErrand({ title: 'Course', ...hours }),
      ],
    })
    expect(await link(/^Work.*10:00–19:00$/)).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox').map((one) => one.ariaLabel)).toEqual(
      ['Done: Course'],
    )
  })

  it('names yesterday when nothing is older', async () => {
    open('/personal', {
      errands: [fakeErrand({ title: 'Meters', date: '2026-03-03' })],
    })
    expect(await link(/^Today.*1 not done yesterday.*1$/)).toBeInTheDocument()
  })

  it('shows plans day by day', async () => {
    open('/personal/plans', { errands: errands() })
    expect(
      await screen.findByRole('heading', { name: 'Tomorrow' }),
    ).toBeInTheDocument()
    // Kate has it: the member sees whose turn it is and cannot tick it.
    expect(await link(/^Cake.*waiting for Kate/)).toBeInTheDocument()
    expect(
      screen.queryByRole('checkbox', { name: 'Done: Cake' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Sunday' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Friday' })).toBeInTheDocument()
    expect(screen.getByText('Thu, Mar 5')).toBeInTheDocument()
    expect(screen.getByText('May 1')).toBeInTheDocument()
  })

  it('shows the errands without a label', async () => {
    open('/personal/unlabelled', { errands: errands() })
    expect(await link(/^Shelf/)).toBeInTheDocument()
    expect(await link(/^Passport.*May 1$/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Doctor/ })).toBeNull()
  })

  it('stands beside the open list on a computer', async () => {
    const { events } = open('/personal', { errands: errands() }, { wide: true })
    expect(await link(/^Doctor/)).toBeInTheDocument()
    expect(await link(/^Today.*1 not done/)).toHaveAttribute(
      'aria-current',
      'page',
    )
    await events.click(await link(/^Car.*2$/))
    expect(await link(/^Car.*2$/)).toHaveAttribute('aria-current', 'page')
    expect(await link('Errand labelled “Car”')).toHaveAttribute(
      'href',
      '/personal/new?label=car',
    )
  })

  it('keeps what is ticked off under the list until it is taken back', async () => {
    const { events, calls } = open('/personal/today', { errands: errands() })
    await events.click(
      await screen.findByRole('checkbox', { name: 'Done: Doctor' }),
    )
    expect(
      await screen.findByRole('heading', { name: 'Done' }),
    ).toBeInTheDocument()
    expect(await link(/^Doctor.*Car, Home.*15:00$/)).toBeInTheDocument()
    const back = screen.getByRole('checkbox', {
      name: 'Return to the list: Doctor',
    })
    expect(back).toBeChecked()
    // What is late is still to do.
    expect(
      screen.getByRole('checkbox', { name: 'Done: Meters' }),
    ).not.toBeChecked()
    await events.click(back)
    expect(
      await screen.findByRole('checkbox', { name: 'Done: Doctor' }),
    ).not.toBeChecked()
    expect(screen.queryByRole('heading', { name: 'Done' })).toBeNull()
    // The message does not offer to undo what is undone already.
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull(),
    )
    expect(sent(calls).map(({ call }) => call.split('/').at(-1))).toEqual([
      'done',
      'reopen',
    ])
  })

  it('says so when everything for today is done', async () => {
    const { events } = open('/personal/today', {
      errands: [fakeErrand({ title: 'Lamp', date: ERRANDS_TODAY })],
    })
    await events.click(
      await screen.findByRole('checkbox', { name: 'Done: Lamp' }),
    )
    expect(
      await screen.findByText('Everything for today is done.'),
    ).toBeInTheDocument()
    expect(await link(/^Lamp$/)).toBeInTheDocument()
  })

  it('asks in the plans, and what is done keeps its place until the page is left', async () => {
    const { events, calls, router } = open('/personal/plans', {
      errands: errands(),
    })
    await events.click(
      await screen.findByRole('checkbox', { name: 'Done: Insurance' }),
    )
    let dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Mark the errand as done?')
    expect(dialog).toHaveTextContent('Insurance')
    await events.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(sent(calls)).toEqual([])

    const tick = async (name: string) => {
      await events.click(
        await screen.findByRole('checkbox', { name: `Done: ${name}` }),
      )
      dialog = await screen.findByRole('alertdialog')
      await events.click(within(dialog).getByRole('button', { name: 'Done' }))
      return screen.findByRole('checkbox', {
        name: `Return to the list: ${name}`,
      })
    }
    expect(await tick('Insurance')).toBeChecked()
    // Its day still stands between tomorrow and May.
    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((one) => one.textContent),
    ).toEqual(['Tomorrow', 'Sunday', 'Friday'])

    // Taken back, it can be done again.
    await events.click(
      screen.getByRole('checkbox', { name: 'Return to the list: Insurance' }),
    )
    expect(await tick('Insurance')).toBeChecked()

    await events.click(await link('Back'))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/personal'),
    )
    await events.click(await link(/^Plans.*2$/))
    expect(await link(/^Passport/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Insurance/ })).toBeNull()
  })

  it('keeps the order of a label when several are done', async () => {
    const { events } = open('/personal/labels/home', {
      errands: ['One', 'Two', 'Three'].map((title, index) =>
        fakeErrand({ title, date: `2026-03-0${index + 5}`, labels: ['home'] }),
      ),
    })
    for (const name of ['Two', 'One']) {
      await events.click(
        await screen.findByRole('checkbox', { name: `Done: ${name}` }),
      )
      const dialog = await screen.findByRole('alertdialog')
      await events.click(within(dialog).getByRole('button', { name: 'Done' }))
      await screen.findByRole('checkbox', {
        name: `Return to the list: ${name}`,
      })
    }
    expect(screen.getAllByRole('checkbox').map((one) => one.ariaLabel)).toEqual(
      ['Return to the list: One', 'Return to the list: Two', 'Done: Three'],
    )
    // Pulled down, the page asks again and shows only what is open.
    const page = screen.getByRole('main')
    const at = (y: number) => ({
      touches: [{ identifier: 0, target: page, clientX: 200, clientY: y }],
    })
    fireEvent.touchStart(page, at(100))
    fireEvent.touchMove(page, at(110))
    fireEvent.touchMove(page, at(300))
    fireEvent.touchEnd(page, { touches: [] })
    await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(1))
  })

  it('asks before it closes an errand with something left', async () => {
    const { events, calls } = open('/personal/unlabelled', {
      errands: [
        fakeErrand({
          title: 'Trip',
          steps: [
            { id: '1', text: 'Papers', done: true },
            { id: '2', text: 'Charger', done: false },
          ],
        }),
      ],
    })
    expect(await link(/^Trip.*1 of 2 steps/)).toBeInTheDocument()
    await events.click(
      await screen.findByRole('checkbox', { name: 'Done: Trip' }),
    )
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('1 step of the checklist is left.')
    expect(sent(calls)).toEqual([])
    await events.click(
      within(dialog).getByRole('button', { name: 'Done anyway' }),
    )
    await waitFor(() => expect(sent(calls)).toHaveLength(1))
  })

  it('offers a way in while there is nothing', async () => {
    open('/personal', { labels: [] })
    expect(
      await screen.findByRole('heading', { name: 'Your errands will be here' }),
    ).toBeInTheDocument()
    expect(await link('Add an errand')).toHaveAttribute('href', '/personal/new')
  })

  it('finds errands by a word and offers a few lists', async () => {
    const { events } = open('/personal/search', {
      errands: [
        ...errands(),
        fakeErrand({
          title: 'Doctor for the cat',
          status: 'done',
          closedAt: '2026-03-03T10:00:00Z',
        }),
      ],
    })
    expect(await link(/^Important.*1$/)).toBeInTheDocument()
    expect(await link(/^Repeating$/)).toBeInTheDocument()
    expect(await link(/^Done.*1$/)).toHaveAttribute('href', '/personal/done')
    await events.type(
      screen.getByRole('searchbox', { name: 'Find an errand' }),
      'doctor',
    )
    expect(await link(/^Doctor.*today, 15:00$/)).toBeInTheDocument()
    expect(await link(/^Doctor for the cat.*yesterday$/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Shelf/ })).toBeNull()
  })

  it('shows what is done, of one label too', async () => {
    const closed = { status: 'done', closedAt: '2026-03-03T10:00:00Z' } as const
    const { events } = open('/personal/labels/home', {
      errands: [
        fakeErrand({ title: 'Lamp', labels: ['home'], ...closed }),
        fakeErrand({ title: 'Oil', labels: ['car'], ...closed }),
        fakeErrand({
          title: 'Rubbish',
          labels: ['home'],
          status: 'missed',
          closedAt: '2026-02-01T10:00:00Z',
        }),
      ],
    })
    await events.click(await link(/^Done.*2$/))
    expect(
      await screen.findByRole('heading', { name: 'Done: Home' }),
    ).toBeInTheDocument()
    expect(await link(/^Lamp.*yesterday$/)).toBeInTheDocument()
    expect(await link(/^Rubbish.*not done.*February 1$/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Oil/ })).toBeNull()
  })
})

describe('labels', () => {
  it('makes one from the first page', async () => {
    const { events, calls, router } = open('/personal', {
      errands: [fakeErrand()],
    })
    await events.click(await findButton('New label'))
    // The tick is there from the start and waits for a name.
    expect(await findButton('Save')).toBeDisabled()
    await events.type(await screen.findByLabelText('Name'), 'Garden')
    // Every sign can be told from the others by its name.
    const signs = screen.getAllByRole('radio').map(({ ariaLabel }) => ariaLabel)
    expect(new Set(signs).size).toBe(24)
    await events.click(screen.getByRole('radio', { name: 'Sprout' }))
    await events.click(button('Save'))
    expect(await link(/^Garden$/)).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
    expect(sent(calls)).toEqual([
      { call: 'POST /labels', body: { name: 'Garden', icon: 'garden' } },
    ])
  })

  it('renames and deletes one from its menu', async () => {
    const { events, data, router } = open('/personal/labels/car')
    await events.click(await findButton('What to do with the label'))
    await events.click(await findButton('Edit label'))
    const name = await screen.findByLabelText('Name')
    await events.clear(name)
    await events.type(name, 'Garage')
    await events.click(button('Save'))
    expect(
      await screen.findByRole('heading', { name: 'Garage' }),
    ).toBeInTheDocument()
    await events.click(button('What to do with the label'))
    await events.click(await findButton('Delete'))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('its errands stay and go to “No label”')
    await events.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/personal'),
    )
    expect(data.labels).toEqual([HOME])
  })
})

describe('a new errand', () => {
  it('needs only a name', async () => {
    const { events, calls, router } = open('/personal/new')
    const title = await screen.findByLabelText('Errand')
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    await events.type(title, 'Read a book{Enter}')
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/personal'),
    )
    expect(sent(calls)).toEqual([
      {
        call: 'POST /errands',
        body: {
          id: expect.any(String),
          title: 'Read a book',
          notes: '',
          importance: 'normal',
          date: null,
          time: null,
          end: null,
          busy: false,
          deadline: false,
          label_ids: [],
          steps: [],
          person_id: null,
          repeat: null,
        },
      },
    ])
  })

  it('takes everything else in windows and screens over it', async () => {
    const { events, calls } = open('/personal/new?label=home&title=Cleaning')
    expect(await screen.findByLabelText('Errand')).toHaveValue('Cleaning')

    await events.click(await findButton(/^Labels.*Home/))
    let sheet = await screen.findByRole('dialog')
    await events.click(within(sheet).getByRole('checkbox', { name: 'Car' }))
    // A new label is made on the way, and what was ticked stays.
    await events.click(within(sheet).getByRole('button', { name: 'New label' }))
    await events.type(await screen.findByLabelText('Name'), 'Garden')
    await events.click(button('Save'))
    sheet = await screen.findByRole('dialog')
    expect(
      await within(sheet).findByRole('checkbox', { name: 'Garden' }),
    ).toBeChecked()
    expect(within(sheet).getByRole('checkbox', { name: 'Car' })).toBeChecked()
    await events.click(within(sheet).getByRole('checkbox', { name: 'Car' }))
    await events.click(within(sheet).getByRole('button', { name: 'Done' }))

    await events.click(await findButton(/^When/))
    sheet = await screen.findByRole('dialog')
    await events.type(within(sheet).getByLabelText('Date'), '2026-03-06')
    await chooseTime(events, within(sheet).getByLabelText('Time'), '10:30')
    await events.click(within(sheet).getByRole('switch', { name: /last day/ }))
    await events.click(within(sheet).getByRole('button', { name: 'Done' }))

    await events.click(await findButton(/^Repeat/))
    await events.click(await findButton('Weeks'))
    await events.click(button('Tue'))
    expect(
      await screen.findByText('Next: March 6, 10, and 13.'),
    ).toBeInTheDocument()
    await events.click(await link('Back'))
    expect(
      await findButton(/^Repeat.*every week, Tue, Fri/),
    ).toBeInTheDocument()

    await events.click(button(/^Who does it/))
    await events.click(await findButton('Kate'))
    await events.click(await findButton(/^Importance/))
    await events.click(await findButton(/^High/))

    await events.click(await findButton('Checklist'))
    expect(await screen.findByLabelText('Step 1')).toHaveFocus()
    await events.type(await screen.findByLabelText('Step 1'), 'Floor{Enter}')
    await events.type(await screen.findByLabelText('Step 2'), 'Windows')
    await events.click(button('Save'))
    await waitFor(() =>
      expect(sent(calls).at(-1)).toMatchObject({
        call: 'POST /errands',
        body: {
          title: 'Cleaning',
          importance: 'high',
          date: '2026-03-06',
          time: '10:30',
          deadline: true,
          label_ids: ['home', expect.any(String)],
          steps: ['Floor', 'Windows'],
          person_id: kate.id,
          repeat: { unit: 'week', every: 1, weekdays: [2, 5] },
        },
      }),
    )
  })

  it('comes from the plan with its day and time, and may only take them up', async () => {
    const { events, calls } = open(
      '/personal/new?title=Work&date=2026-03-05&time=09:30',
    )
    await events.click(await findButton(/^When.*tomorrow, 09:30$/))
    const sheet = within(await screen.findByRole('dialog'))
    await chooseTime(events, sheet.getByLabelText('Until'), '09:00')
    expect(sheet.getByRole('alert')).toHaveTextContent('later than the start')
    expect(sheet.getByRole('button', { name: 'Done' })).toBeDisabled()
    await chooseTime(events, sheet.getByLabelText('Until'), '18:30')
    // Another start keeps the length, as far as the day is long.
    await chooseTime(events, sheet.getByLabelText('Time'), '10:00')
    expect(sheet.getByLabelText(/^Until/)).toHaveTextContent('19:00')
    await chooseTime(events, sheet.getByLabelText('Time'), '15:00')
    expect(sheet.getByLabelText(/^Until/)).toHaveTextContent('00:00')
    await chooseTime(events, sheet.getByLabelText('Time'), '10:00')
    await events.click(sheet.getByRole('button', { name: 'Done' }))

    expect(
      await findButton(/^When.*tomorrow, 10:00–19:00$/),
    ).toBeInTheDocument()
    await events.click(
      screen.getByRole('switch', { name: /^Only takes up time/ }),
    )
    await events.click(button('Save'))
    await waitFor(() =>
      expect(sent(calls).at(-1)?.body).toMatchObject({
        date: '2026-03-05',
        time: '10:00',
        end: '19:00',
        busy: true,
      }),
    )
  })

  it('counts the repeat from when it is done', async () => {
    const { events, calls } = open('/personal/new?title=Water')
    await events.click(await findButton(/^Repeat/))
    await events.click(await findButton('Weeks'))
    await events.click(screen.getByRole('switch'))
    await events.selectOptions(
      screen.getByLabelText('How often'),
      '14 days after it is done',
    )
    await events.click(button(/^Ends.*never$/))
    const sheet = await screen.findByRole('dialog')
    await events.type(within(sheet).getByLabelText('Date'), '2026-06-01')
    await events.click(within(sheet).getByRole('button', { name: 'Done' }))
    expect(await findButton(/^Ends.*June 1, 2026$/)).toBeInTheDocument()
    await events.click(await link('Back'))
    await events.click(await findButton('Save'))
    await waitFor(() =>
      expect(sent(calls).at(-1)?.body).toMatchObject({
        date: ERRANDS_TODAY,
        repeat: { unit: 'after_done', every: 14, until: '2026-06-01' },
      }),
    )
  })

  it('starts from a template, and one that is not needed goes', async () => {
    const { events, calls, data } = open('/personal/new?date=2026-03-07', {
      templates: [
        {
          id: 'trip',
          name: 'Trip',
          content: {
            title: 'Pack',
            steps: ['Papers', 'Charger'],
            label_ids: ['car'],
          },
        },
        { id: 'old', name: 'Old', content: { title: 'Old' } },
      ],
    })
    await events.click(await findButton('Take from a template'))
    await events.click(await findButton('Remove templates'))
    await events.click(button('Delete the template: Old'))
    const dialog = await screen.findByRole('alertdialog')
    await events.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(data.templates).toHaveLength(1))
    await events.click(button('Remove templates'))
    await events.click(await findButton(/^Trip.*Car · 2 steps/))
    expect(await screen.findByLabelText('Errand')).toHaveValue('Pack')
    await events.click(button('Save'))
    await waitFor(() =>
      expect(sent(calls).at(-1)?.body).toMatchObject({
        title: 'Pack',
        date: '2026-03-07',
        label_ids: ['car'],
        steps: ['Papers', 'Charger'],
      }),
    )
  })

  it('leads to friends while there are none', async () => {
    const { events } = open('/personal/new', {}, { alone: true })
    await events.click(await findButton(/^Who does it/))
    expect(await link('Friends')).toHaveAttribute('href', '/profile/friends')
  })
})

describe('an errand', () => {
  const cleaning = () =>
    fakeErrand({
      title: 'Cleaning',
      date: '2026-03-06',
      labels: ['home'],
      repeat: { unit: 'week', every: 1, weekdays: [5] },
      steps: [{ id: 'floor', text: 'Floor', done: false }],
    })

  it('ticks a step and adds one more', async () => {
    const errand = cleaning()
    const { events, calls } = open(`/personal/errands/${errand.id}`, {
      errands: [errand],
    })
    expect(
      await screen.findByRole('heading', { name: 'Cleaning' }),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('checkbox', { name: 'Floor' }))
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Floor' })).toBeChecked(),
    )
    await events.click(button('Step'))
    await events.type(screen.getByLabelText('New step'), 'Windows{Enter}')
    expect(
      await screen.findByRole('checkbox', { name: 'Windows' }),
    ).toBeInTheDocument()
    expect(sent(calls)).toEqual([
      { call: `PUT /errands/${errand.id}/steps/floor`, body: { done: true } },
      {
        call: `PATCH /errands/${errand.id}`,
        body: {
          steps: [
            { id: 'floor', text: 'Floor' },
            { id: null, text: 'Windows' },
          ],
          for_series: true,
        },
      },
    ])
  })

  it('changes a thing with a tap on its row', async () => {
    const errand = cleaning()
    const { events, calls } = open(`/personal/errands/${errand.id}`, {
      errands: [errand],
    })
    await events.click(await findButton(/^When/))
    const sheet = await screen.findByRole('dialog')
    expect(sheet).toHaveTextContent('Only this time moves')
    // A series lives by its days.
    expect(within(sheet).queryByRole('button', { name: 'No date' })).toBeNull()
    await events.click(within(sheet).getByRole('button', { name: 'Monday' }))
    await events.click(within(sheet).getByRole('button', { name: 'Done' }))
    expect(await findButton(/^When.*Mon, March 9/)).toBeInTheDocument()

    await events.click(button(/^Importance/))
    await events.click(await findButton(/^High/))
    expect(await findButton(/^Importance.*high/)).toBeInTheDocument()

    await events.click(button(/^Repeat/))
    await events.click(await findButton('No'))
    await events.click(button('Save'))
    expect(await findButton(/^Repeat.*no$/)).toBeInTheDocument()
    expect(sent(calls)).toEqual([
      {
        call: `PATCH /errands/${errand.id}`,
        body: { date: '2026-03-09', for_series: false },
      },
      {
        call: `PATCH /errands/${errand.id}`,
        body: { importance: 'high', for_series: true },
      },
      {
        call: `PATCH /errands/${errand.id}`,
        body: { repeat: null, for_series: true },
      },
    ])
  })

  it('changes the hours of this one, or of the next ones too', async () => {
    const work = fakeErrand({
      title: 'Work',
      date: ERRANDS_TODAY,
      time: '10:00',
      end: '19:00',
      busy: true,
      repeat: { unit: 'week', every: 1, weekdays: [1, 2, 3, 4, 5] },
    })
    const { events, calls } = open(`/personal/errands/${work.id}`, {
      errands: [work],
    })
    // There is nothing to mark.
    expect(await screen.findByText('Today, 10:00–19:00')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).toBeNull()

    const until = async (time: string, all: boolean) => {
      await events.click(await findButton(/^When/))
      const sheet = within(await screen.findByRole('dialog'))
      expect(sheet.queryByRole('switch', { name: /^The next/ })).toBeNull()
      await chooseTime(events, sheet.getByLabelText('Until'), time)
      const switched = sheet.getByRole('switch', { name: /^The next/ })
      if (all) await events.click(switched)
      await events.click(sheet.getByRole('button', { name: 'Done' }))
      await findButton(new RegExp(`^When.*10:00–${time}$`))
    }
    await until('18:00', false)
    await until('17:00', true)
    await events.click(
      screen.getByRole('switch', { name: /^Only takes up time/ }),
    )
    expect(
      await screen.findByRole('checkbox', { name: 'Done' }),
    ).toBeInTheDocument()
    expect(sent(calls).map(({ body }) => body)).toEqual([
      { time: '10:00', end: '18:00', for_series: false },
      { time: '10:00', end: '17:00', for_series: true },
      { busy: false, for_series: true },
    ])
  })

  it('changes its words on a page of their own', async () => {
    const errand = cleaning()
    const { events, calls, router } = open(`/personal/errands/${errand.id}`, {
      errands: [errand],
    })
    await events.click(await findButton('What to do with the errand'))
    await events.click(await findButton('Edit the errand'))
    const title = await screen.findByLabelText('Errand')
    await events.clear(title)
    await events.type(title, 'Big cleaning')
    expect(
      screen.getByText('This errand and all the next ones change.'),
    ).toBeInTheDocument()
    await events.click(button('Save'))
    expect(
      await screen.findByRole('heading', { name: 'Big cleaning' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(
      `/personal/errands/${errand.id}`,
    )
    expect(sent(calls)[0].body).toEqual({
      title: 'Big cleaning',
      for_series: true,
    })
  })

  it('is kept as a template and is deleted from its menu', async () => {
    const errand = cleaning()
    const { events, data, router } = open(`/personal/errands/${errand.id}`, {
      errands: [errand],
    })
    await events.click(await findButton('What to do with the errand'))
    await events.click(await findButton('Keep as a template'))
    expect(await screen.findByText('Template saved')).toBeInTheDocument()
    expect(data.templates[0]).toMatchObject({
      name: 'Cleaning',
      content: { label_ids: ['home'], steps: ['Floor'] },
    })
    await events.click(button('What to do with the errand'))
    await events.click(await findButton('Delete'))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('It will not repeat any more.')
    await events.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/personal'),
    )
    expect(data.errands).toEqual([])
  })

  it('returns a closed one to the list', async () => {
    const errand = fakeErrand({
      status: 'done',
      closedAt: '2026-03-03T10:00:00Z',
    })
    const { events } = open(`/personal/errands/${errand.id}`, {
      errands: [errand],
    })
    expect(
      await screen.findByText('Done March 3 by Demo User.'),
    ).toBeInTheDocument()
    await events.click(button('What to do with the errand'))
    await events.click(await findButton('Return to the list'))
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Done' })).not.toBeChecked(),
    )
  })
})

describe('with friends', () => {
  it('takes or declines what a friend asks for', async () => {
    const { events, data } = open('/personal/given', {
      errands: [
        fakeErrand({
          title: 'Tap',
          date: '2026-03-06',
          owner: kate.id,
          person: 'me',
        }),
        fakeErrand({ title: 'Lamp', owner: kate.id, person: 'me' }),
        fakeErrand({
          title: 'Suit',
          date: '2026-03-05',
          labels: ['home'],
          repeat: { unit: 'week', every: 1, weekdays: [4] },
          person: kate.id,
          accepted: true,
        }),
      ],
    })
    expect(
      await screen.findByRole('heading', { name: 'They ask me' }),
    ).toBeInTheDocument()
    expect(await link(/^Tap.*from Kate, Fri, March 6/)).toBeInTheDocument()
    // Who has it and for when; the rest is on its page.
    expect(await link(/^Suit\s*Kate does it, tomorrow$/)).toBeInTheDocument()
    await events.click(screen.getAllByRole('button', { name: 'I will' })[0])
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: /Tap|Lamp/ })).not.toBeNull(),
    )
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'I will' })).toHaveLength(1),
    )
    await events.click(button('I cannot'))
    await waitFor(() => expect(data.errands).toHaveLength(2))
  })

  it("shows one that is taken without what is its owner's", async () => {
    const errand = fakeErrand({
      title: 'Tap',
      owner: kate.id,
      person: 'me',
      accepted: true,
    })
    const { events, data } = open(`/personal/errands/${errand.id}`, {
      errands: [errand],
    })
    expect(await screen.findByText('Given by Kate')).toBeInTheDocument()
    expect(screen.queryByText('Labels')).toBeNull()
    expect(screen.queryByRole('button', { name: /^When/ })).toBeNull()
    await events.click(button('What to do with the errand'))
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
    await events.click(await findButton('Give the errand back'))
    await waitFor(() => expect(data.errands).toEqual([]))
  })
})

describe('with an assistant', () => {
  it('shows what it has read and adds what the member keeps', async () => {
    const { events, calls } = open('/personal/assistant', {
      check: {
        problem: null,
        errands: [
          {
            errand: { title: 'Dentist', date: '2026-03-10' },
            problems: ['time'],
            unknown_labels: ['Teeth'],
          },
          { errand: { title: 'Lamp' }, problems: [], unknown_labels: [] },
        ],
      },
    })
    await events.click(await findButton('Paste the text'))
    await events.type(
      await screen.findByLabelText("The assistant's answer"),
      'anything',
    )
    await events.click(button('Check'))
    expect(
      await screen.findByRole('heading', { name: '2 errands found' }),
    ).toBeInTheDocument()
    expect(screen.getByText('The time could not be read.')).toBeInTheDocument()
    expect(screen.getByText('No such labels: Teeth.')).toBeInTheDocument()
    await events.click(screen.getByRole('checkbox', { name: 'Add “Lamp”' }))
    await events.click(button(/Dentist/))
    // It opens as a new errand does; Back returns to the list with the change.
    await events.click(await findButton(/^When/))
    const dialog = await screen.findByRole('dialog')
    await chooseTime(events, within(dialog).getByLabelText('Time'), '12:00')
    await events.click(within(dialog).getByRole('button', { name: 'Done' }))
    await events.click(await link('Back'))
    await events.click(await findButton('Add 1 errand'))
    expect(await screen.findByText('1 errand added')).toBeInTheDocument()
    expect(sent(calls).at(-1)).toMatchObject({
      call: 'POST /errands/batch',
      body: {
        errands: [{ title: 'Dentist', date: '2026-03-10', time: '12:00' }],
      },
    })
  })

  it('says what is wrong with an answer', async () => {
    const { events } = open('/personal/assistant')
    await events.click(await findButton('Paste the text'))
    await events.type(
      await screen.findByLabelText("The assistant's answer"),
      'hello',
    )
    await events.click(button('Check'))
    expect(await screen.findByText(/There is no JSON here/)).toBeInTheDocument()
  })
})

describe('the request to an assistant', () => {
  const copies = () => {
    const copied: string[] = []
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation((text) => {
      copied.push(text)
      return Promise.resolve()
    })
    return copied
  }

  it('is copied, and an answer in a file leads to what was found', async () => {
    const { events } = open('/personal/assistant', {
      check: {
        problem: null,
        errands: [
          {
            errand: {
              title: 'Tyres',
              importance: 'high',
              date: '2026-03-10',
              label_ids: [CAR.id],
              person_id: kate.id,
              repeat: { unit: 'month', week: 2, weekdays: [2] },
            },
            problems: [],
            unknown_labels: [],
          },
        ],
      },
    })
    const copied = copies()
    await events.click(await findButton('Copy the request'))
    expect(copied).toEqual(['The rules for an assistant'])
    await events.upload(
      screen.getByLabelText('Choose a file', { selector: 'input' }),
      new File(['{}'], 'errands.json', { type: 'application/json' }),
    )
    // Everything that will be stored stands in the row.
    const row = await findButton(/Tyres/)
    expect(row).toHaveTextContent(
      'Car · Kate does it · Tue, March 10 · every month, on the 2nd Tue',
    )
    expect(
      within(row).getByRole('img', { name: 'High importance' }),
    ).toBeInTheDocument()
    await events.click(button('Load another answer'))
    expect(await findButton('Paste the text')).toBeInTheDocument()
  })

  it('stands on the page when it cannot be copied', async () => {
    const { events } = open('/personal/assistant')
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error())
    await events.click(await findButton('Copy the request'))
    expect(await screen.findByLabelText('The request')).toHaveValue(
      'The rules for an assistant',
    )
  })

  it.each([
    ['cut', 'Lamp', null, 'The JSON breaks off at “Lamp”.'],
    ['cut', null, null, 'The JSON breaks off. Ask'],
    ['broken', null, 7, 'The JSON has an error in line 7.'],
    ['broken', null, null, 'The JSON has an error. Ask'],
    ['foreign', null, null, 'there are no errands in it'],
    ['empty', null, null, 'The assistant has found no errands.'],
    ['too_many', null, null, 'Up to 100 errands'],
  ] as const)(
    'an answer that is %s (%s, %s) can be corrected by the assistant',
    async (code, near, line, text) => {
      const { events } = open('/personal/assistant', {
        check: { errands: [], problem: { code, near, line } },
      })
      const copied = copies()
      await events.click(await findButton('Paste the text'))
      await events.type(
        await screen.findByLabelText("The assistant's answer"),
        'anything',
      )
      await events.click(button('Check'))
      expect(await screen.findByRole('alert')).toHaveTextContent(text)
      await events.click(button('Copy the error for the assistant'))
      expect(copied.join()).toContain(text)
    },
  )

  it('a file that is too big is not even sent', async () => {
    const { events, calls } = open('/personal/assistant')
    await findButton('Choose a file')
    await events.upload(
      screen.getByLabelText('Choose a file', { selector: 'input' }),
      new File(['x'.repeat(9_000_000)], 'big.json'),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('too big')
    expect(sent(calls)).toEqual([])
  })
})

describe('without an answer from the server', () => {
  it.each([
    ['/personal/today', 'home'],
    ['/personal/plans', 'errands'],
    ['/personal/given', 'errands'],
    ['/personal/done', 'errands'],
    ['/personal/assistant', 'assistant-request'],
    ['/personal/errands/lamp', 'lamp'],
    ['/personal/errands/lamp/edit', 'lamp'],
    ['/personal/new?view=templates', 'templates'],
  ])('%s offers to try again', async (path, part) => {
    const data = noErrands({
      friends: [kate],
      labels: [HOME],
      errands: [fakeErrand({ id: 'lamp', title: 'Lamp', date: ERRANDS_TODAY })],
    })
    let down = true
    fakeApi(
      member,
      combine(
        ({ path: asked }) =>
          down && new RegExp(`/personal/(.*/)?${part}([?]|$)`).test(asked)
            ? json(500, { error: { code: 'internal_error' } })
            : undefined,
        fakeErrands(data),
        fakeFriends(noFriends({ friends: data.friends })),
      ),
    )
    renderRoute(path)
    const again = await screen.findByRole(
      'button',
      { name: 'Try again' },
      { timeout: 5000 },
    )
    down = false
    await userEvent.setup().click(again)
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull(),
    )
  })
})

describe('reminders', () => {
  it('Today reminds of errands and leads to them', async () => {
    fakeApi(
      member,
      fakeReminders(
        [
          demoReminder('personal.errand', { trigger: 'records', days: null }),
          demoWaiting('personal.asked'),
        ],
        {
          'personal.errand': {
            ref: 'errand:meters',
            title: 'Meters',
            due_on: ERRANDS_TODAY,
          },
        },
      ),
    )
    renderRoute('/')
    expect(
      await screen.findByRole('heading', { name: 'Meters' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/^Due/)).toBeInTheDocument()
    expect(await link('Open the errand')).toHaveAttribute(
      'href',
      '/personal/errands/meters',
    )
    expect(
      await link(
        /A friend has given you an errand.*2 errands wait for your answer/,
      ),
    ).toHaveAttribute('href', '/personal/given')
  })

  it('are set in the section', async () => {
    fakeApi(
      member,
      combine(
        fakeReminders([
          demoReminder('personal.errand', { trigger: 'records', days: null }),
        ]),
        fakeErrands(),
      ),
    )
    renderRoute('/personal/settings')
    await userEvent
      .setup()
      .click(await screen.findByRole('switch', { name: 'Errands' }))
    expect(await screen.findByText('Off')).toBeInTheDocument()
  })
})
