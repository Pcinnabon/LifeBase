import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { demoUser, fakeApi } from '@/test/fakeApi'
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
    expect(await link(/^Meters.*March 1$/)).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: 'High importance' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Wednesday, March 4' }),
    ).toBeInTheDocument()
    expect(await link(/^Doctor.*Car, Home.*15:00$/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Tap/ })).toBeNull()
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
    expect(
      screen.getByRole('heading', { name: 'Friday, May 1' }),
    ).toBeInTheDocument()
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
    ).toEqual(['Tomorrow', 'Sunday', 'Friday, May 1'])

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
    await events.type(await screen.findByLabelText('Name'), 'Garden')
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
    await events.type(within(sheet).getByLabelText('Time'), '10:30')
    await events.click(within(sheet).getByRole('switch', { name: /last day/ }))
    await events.click(within(sheet).getByRole('button', { name: 'Done' }))

    await events.click(await findButton(/^Repeat/))
    await events.click(await findButton('Weeks'))
    await events.click(button('Tue'))
    expect(
      await screen.findByText(/Next: March 6, March 10, March 13\./),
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

  it('counts the repeat from when it is done', async () => {
    const { events, calls } = open('/personal/new?title=Water')
    await events.click(await findButton(/^Repeat/))
    await events.click(await findButton('Weeks'))
    await events.click(screen.getByRole('switch'))
    const count = screen.getByLabelText('Every how many weeks')
    await events.clear(count)
    await events.type(count, '2')
    expect(
      await screen.findByText(/^14 days after it is done\./),
    ).toBeInTheDocument()
    await events.click(await link('Back'))
    await events.click(await findButton('Save'))
    await waitFor(() =>
      expect(sent(calls).at(-1)?.body).toMatchObject({
        date: ERRANDS_TODAY,
        repeat: { unit: 'after_done', every: 14 },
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
        fakeErrand({ title: 'Suit', person: kate.id, accepted: true }),
      ],
    })
    expect(
      await screen.findByRole('heading', { name: 'They ask me' }),
    ).toBeInTheDocument()
    expect(await link(/^Tap.*from Kate · Fri, March 6/)).toBeInTheDocument()
    expect(await link(/^Suit.*Kate does it/)).toBeInTheDocument()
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
    await events.type(within(dialog).getByLabelText('Time'), '12:00')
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
