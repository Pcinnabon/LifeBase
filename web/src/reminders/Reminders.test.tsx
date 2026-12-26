import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UserResponse } from '@/api/generated'
import { hideToast } from '@/components/toastStore'
import en from '@/locales/en/reminders.json'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import { fakeExpenses, sampleExpenses } from '@/test/fakeExpenses'
import { combine } from '@/test/fakePrograms'
import {
  demoReminder,
  demoWaiting,
  fakeReminders,
  REMINDER_TODAY,
} from '@/test/fakeReminders'
import { demoWatchlist, fakeWatchlists } from '@/test/fakeWatchlists'
import { fakeWeights } from '@/test/fakeWeights'
import { demoToday, fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'
import { REMINDER_KINDS } from './kinds'

afterEach(() => {
  onlineManager.setOnline(true)
  for (let id = 0; id < 50; id += 1) hideToast(id)
  vi.unstubAllGlobals()
})

const everything: Partial<UserResponse> = {
  enabled_sections: ['workouts', 'watchlist', 'health'],
}
const weekend = demoWatchlist('Weekend')
const yesterday = { date: '2026-03-03', weight_kg: 72.4 }

function open(path: string, reminders: FakeRoutes, ...routes: FakeRoutes[]) {
  const calls = fakeApi(
    demoUser(everything),
    combine(
      reminders,
      ...routes,
      fakeWeights([yesterday]),
      fakeWatchlists([weekend]),
      fakeWorkouts([demoToday({ scheduled: false })]),
    ),
  )
  return { calls, ...renderRoute(path) }
}

/** Titles without a rating and today's weight. */
const both = () => fakeReminders([demoWaiting(), demoReminder()])
/** Every Monday. */
const weekly = demoReminder('health.weight', {
  repeat: 'weekly',
  starts_on: '2026-02-02',
  next_on: '2026-03-09',
  changed: true,
})

/** The rows of the block of reminders. */
async function block() {
  const title = await screen.findByRole('heading', { name: 'Reminders' })
  return within(title.closest('section')!)
}

/** Every following request fails. */
function breakServer() {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(json(500, { error: { code: 'internal_error' } })),
    ),
  )
}

const changes = (calls: { method: string; path: string; body?: unknown }[]) =>
  calls.filter(({ method }) => method === 'PATCH').map(({ body }) => body)

describe('on Today', () => {
  it('they stand under the workout, the most important first', async () => {
    open('/', both(), fakeWorkouts([demoToday()]))
    const rows = await block()
    expect(screen.getByRole('heading', { name: 'Upper body A' })).toBeVisible()
    expect(
      rows
        .getAllByRole('button')
        .map((row) => row.textContent)
        .filter(Boolean),
    ).toEqual([
      'Log weightLast recorded yesterday',
      'Rate watched titles2 unrated movies',
    ])
  })

  it('the most important one leads a day without tasks, whatever it is', async () => {
    open('/', fakeReminders([demoWaiting()]))
    expect(
      await screen.findByRole('heading', { name: 'Rate watched titles' }),
    ).toBeVisible()
    expect(screen.getByText('2 unrated movies')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Rate' })).toBeVisible()
    expect(screen.queryByText('All done for today')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Reminders' })).toBeNull()
  })

  it('a page opened from one leads back to Today', async () => {
    fakeApi(
      demoUser({ enabled_sections: ['expenses'] }),
      combine(
        fakeReminders([demoWaiting('expenses.receipts')]),
        fakeExpenses(sampleExpenses()),
      ),
    )
    const { router } = renderRoute('/')
    const events = userEvent.setup()
    await events.click(await screen.findByRole('link', { name: 'Add' }))
    expect(router.state.location.pathname).toBe('/expenses/add')
    expect(screen.queryByRole('link', { name: 'Close section' })).toBeNull()
    await events.click(await screen.findByRole('link', { name: 'Back' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })

  it('at most three show at once', async () => {
    const record = (n: number) => ({ ref: `demo:${n}`, title: `Demo ${n}` })
    open(
      '/',
      fakeReminders([demoReminder('watchlist.unrated')], {
        'watchlist.unrated': [1, 2, 3, 4, 5, 6].map(record),
      }),
    )
    const events = userEvent.setup()
    const rows = await block()
    // The first one is the main task.
    expect(screen.getByRole('heading', { name: 'Demo 1' })).toBeVisible()
    expect(rows.getAllByText(/^Demo/)).toHaveLength(3)
    await events.click(rows.getByRole('button', { name: '2 more' }))
    expect(rows.getAllByText(/^Demo/)).toHaveLength(5)
  })

  it('a kind of a newer server is left out', async () => {
    open('/', fakeReminders([demoReminder('health.pressure')]))
    expect(await screen.findByText('All done for today')).toBeInTheDocument()
  })

  it('later hides one, and undo brings it back', async () => {
    const { calls } = open('/', both(), fakeWorkouts([demoToday()]))
    const events = userEvent.setup()
    const rows = await block()
    await events.click(
      rows.getByRole('button', { name: 'Actions · Log weight' }),
    )
    const actions = within(
      await screen.findByRole('dialog', { name: 'Log weight' }),
    )
    expect(
      actions
        .getAllByRole('button')
        .map((row) => row.textContent.replaceAll('\u00a0', ' '))
        .filter(Boolean),
    ).toEqual([
      'Remind me tomorrowBack on March 5',
      'Remind me in a weekBack on March 11',
      // Nothing to skip: for a daily one it is the same as tomorrow.
      'AdjustEvery day · High importance',
      'Switch offSwitch it on again in the profile',
      'Cancel',
    ])
    await events.click(actions.getByRole('button', { name: /in a week/ }))
    expect(
      await screen.findByText('We’ll remind you on March 11'),
    ).toBeVisible()
    await waitFor(() =>
      expect(screen.queryByText('Last recorded yesterday')).toBeNull(),
    )
    expect(calls.find(({ method }) => method === 'PUT')).toMatchObject({
      path: '/api/v1/reminders/health.weight/answer',
      body: { answer: 'later', days: 7, ref: '' },
    })
    await events.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Last recorded yesterday')).toBeVisible()
  })

  it('any can be switched off where it shows', async () => {
    const { calls } = open('/', both())
    const events = userEvent.setup()
    expect(
      await screen.findByRole('heading', { name: 'Log weight' }),
    ).toBeVisible()
    await events.click(screen.getByRole('button', { name: 'Not now' }))
    await events.click(
      await screen.findByRole('button', { name: /^Switch off/ }),
    )
    expect(await screen.findByText('Reminder switched off')).toBeVisible()
    // The next one takes its place.
    expect(
      await screen.findByRole('heading', { name: 'Rate watched titles' }),
    ).toBeVisible()
    expect(calls.find(({ method }) => method === 'PATCH')).toMatchObject({
      path: '/api/v1/reminders/health.weight',
      body: { enabled: false },
    })
  })

  it('a record can be left alone for good', async () => {
    const { calls } = open(
      '/',
      fakeReminders(
        [
          demoReminder('watchlist.unrated', {
            trigger: 'records',
            repeat: null,
            importance: null,
          }),
        ],
        { 'watchlist.unrated': { ref: 'demo:1', title: 'Milk', due_on: null } },
      ),
    )
    const events = userEvent.setup()
    expect(await screen.findByRole('heading', { name: 'Milk' })).toBeVisible()
    await events.click(screen.getByRole('button', { name: 'Not now' }))
    const mute = await screen.findByRole('button', {
      name: 'Stop reminding me of this',
    })
    // Each record has its own importance, so there is nothing to set.
    expect(screen.queryByRole('button', { name: /^Adjust/ })).toBeNull()
    await events.click(mute)
    expect(
      await screen.findByText('We won’t remind you of this again'),
    ).toBeVisible()
    expect(calls.find(({ method }) => method === 'PUT')?.body).toEqual({
      answer: 'mute',
      ref: 'demo:1',
    })
  })

  it('an answer that did not get through can be sent again', async () => {
    open('/', both(), fakeWorkouts([demoToday()]))
    const events = userEvent.setup()
    const rows = await block()
    await events.click(
      rows.getByRole('button', { name: 'Actions · Log weight' }),
    )
    breakServer()
    await events.click(await screen.findByRole('button', { name: /tomorrow/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Couldn’t put it off. Check your connection.',
    )
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible()
    expect(rows.getByText('Last recorded yesterday')).toBeVisible()
  })

  it('its settings stay open when the reminder leaves the page', async () => {
    open('/', both())
    const events = userEvent.setup()
    await events.click(await screen.findByRole('button', { name: 'Not now' }))
    await events.click(await screen.findByRole('button', { name: /^Adjust/ }))
    const sheet = within(await screen.findByRole('dialog', { name: 'Weight' }))
    await events.click(sheet.getByRole('button', { name: 'Month' }))
    // The next one leads the day already, behind the sheet.
    await waitFor(() =>
      expect(screen.queryByText('Last recorded yesterday')).toBeNull(),
    )
    expect(screen.getByText('2 unrated movies')).toBeInTheDocument()
    expect(sheet.getByLabelText('First reminder')).toHaveValue('2026-04-04')
  })

  it('a rarer one can be skipped or adjusted right there', async () => {
    const { calls } = open(
      '/',
      fakeReminders([weekly]),
      fakeWorkouts([demoToday()]),
    )
    const events = userEvent.setup()
    const rows = await block()
    const menu = () =>
      events.click(rows.getByRole('button', { name: 'Actions · Log weight' }))
    await menu()
    await events.click(await screen.findByRole('button', { name: /^Adjust/ }))
    const sheet = within(await screen.findByRole('dialog', { name: 'Weight' }))
    expect(sheet.getByLabelText('First reminder')).toHaveValue('2026-03-09')
    await events.click(sheet.getByRole('button', { name: 'Close' }))
    await menu()
    const skip = await screen.findByRole('button', { name: /^Skip this time/ })
    expect(skip).toHaveTextContent('Next on March 9, as scheduled')
    await events.click(skip)
    expect(
      await screen.findByText('We’ll remind you on March 11'),
    ).toBeVisible()
    expect(calls.find(({ method }) => method === 'PUT')?.body).toEqual({
      answer: 'skip',
      ref: '',
    })
  })
})

describe('the settings in the profile', () => {
  const PROFILE = '/profile/reminders'
  /** Opens the settings of the weight. */
  async function weight(events: ReturnType<typeof userEvent.setup>) {
    await events.click(await screen.findByRole('button', { name: /^Weight/ }))
    return within(await screen.findByRole('dialog', { name: 'Weight' }))
  }

  it('name every reminder with its rule and a switch, by how it comes', async () => {
    const { calls } = open(PROFILE, both())
    const events = userEvent.setup()
    const toggle = await screen.findByRole('switch', { name: 'Weight' })
    expect(toggle).toBeChecked()
    const under = (title: string) =>
      screen.getByRole('heading', { name: title }).closest('section')!
    expect(under('On a schedule')).toHaveTextContent(
      'WeightEvery dayHealth · High importance',
    )
    expect(under('After an event')).toHaveTextContent(
      'Rate watched titlesWhile a watched title has no ratingWatchlists · Low importance',
    )
    await events.click(toggle)
    await waitFor(() => expect(toggle).not.toBeChecked())
    expect(under('On a schedule')).toHaveTextContent('WeightOffHealth')
    expect(under('On a schedule')).not.toHaveTextContent('High importance')
    // Nothing to set while it is off.
    expect(screen.queryByRole('button', { name: /^Weight/ })).toBeNull()
    expect(changes(calls)).toEqual([{ enabled: false }])
  })

  it('save every choice at once', async () => {
    const { calls } = open(PROFILE, both())
    const events = userEvent.setup()
    const sheet = await weight(events)
    // A daily one has no date, and nothing was changed yet.
    expect(sheet.getByText(/quiet until tomorrow/)).toBeVisible()
    expect(sheet.queryByLabelText('First reminder')).toBeNull()
    expect(sheet.queryByRole('button', { name: /defaults/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()

    // The first date is a week away, on the same weekday.
    await events.click(sheet.getByRole('button', { name: 'Week' }))
    const date = await sheet.findByLabelText('First reminder')
    expect(date).toHaveValue('2026-03-11')
    expect(
      sheet.getByText('Then every Wednesday: March 18, March 25.'),
    ).toBeVisible()
    await waitFor(() =>
      expect(sheet.getByRole('button', { name: 'Low' })).toBeEnabled(),
    )
    await events.click(sheet.getByRole('button', { name: 'Low' }))
    await waitFor(() =>
      expect(changes(calls)).toEqual([
        { repeat: 'weekly', starts_on: '2026-03-11' },
        { importance: 'low' },
      ]),
    )
    // Closing asks nothing.
    await events.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(
      screen.getByText('Every week · next on March 11').parentElement,
    ).toHaveTextContent('Health · Low importance')
  })

  it.each([
    ['2 weeks', '2026-03-18', 'Then every two weeks: April 1, April 15.'],
    ['Month', '2026-04-04', 'Then every month: May 4, June 4.'],
  ])('start one period from today: %s', async (name, day, next) => {
    open(PROFILE, both())
    const events = userEvent.setup()
    const sheet = await weight(events)
    await events.click(sheet.getByRole('button', { name }))
    expect(await sheet.findByLabelText('First reminder')).toHaveValue(day)
    expect(sheet.getByText(next)).toBeVisible()
  })

  it('keep the date when a rarer one changes its rhythm, and name short months', async () => {
    const { calls } = open(PROFILE, fakeReminders([weekly]))
    const events = userEvent.setup()
    const sheet = await weight(events)
    const date = sheet.getByLabelText('First reminder')
    expect(date).toHaveAttribute('min', REMINDER_TODAY)
    fireEvent.change(date, { target: { value: '2026-03-31' } })
    expect(
      await sheet.findByText('Then every Tuesday: April 7, April 14.'),
    ).toBeVisible()
    const month = sheet.getByRole('button', { name: 'Month' })
    await waitFor(() => expect(month).toBeEnabled())
    await events.click(month)
    expect(
      await sheet.findByText('Then every month: April 30, May 31.'),
    ).toBeVisible()
    expect(changes(calls)).toEqual([
      { repeat: 'weekly', starts_on: '2026-03-31' },
      { repeat: 'monthly', starts_on: '2026-03-31' },
    ])
  })

  it('do not save a date that has passed', async () => {
    const { calls } = open(PROFILE, fakeReminders([weekly]))
    const sheet = await weight(userEvent.setup())
    fireEvent.change(sheet.getByLabelText('First reminder'), {
      target: { value: '2026-03-03' },
    })
    expect(
      sheet.getByText(
        'Choose today or a later day. Until then the previous date stays.',
      ),
    ).toBeVisible()
    expect(changes(calls)).toEqual([])
  })

  it('bring the previous value back when the server did not take a change', async () => {
    open(PROFILE, fakeReminders([weekly]))
    const events = userEvent.setup()
    const sheet = await weight(events)
    breakServer()
    await events.click(sheet.getByRole('button', { name: 'Low' }))
    expect(await sheet.findByRole('alert')).toHaveTextContent(
      'Couldn’t save. Previous setting restored.',
    )
    expect(sheet.getByRole('button', { name: 'High' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const date = sheet.getByLabelText('First reminder')
    fireEvent.change(date, { target: { value: '2026-03-20' } })
    await waitFor(() => expect(date).toHaveValue('2026-03-09'))
    expect(sheet.getByRole('alert')).toBeVisible()
  })

  it('offer the defaults back only for a changed one', async () => {
    const { calls } = open(PROFILE, fakeReminders([weekly]))
    const events = userEvent.setup()
    const sheet = await weight(events)
    const reset = sheet.getByRole('button', { name: /^Restore the defaults/ })
    expect(reset).toHaveTextContent('Every day, high importance')
    await events.click(reset)
    await waitFor(() => expect(reset).not.toBeInTheDocument())
    expect(sheet.getByRole('button', { name: 'Day' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(calls.find(({ method }) => method === 'POST')?.path).toBe(
      '/api/v1/reminders/health.weight/reset',
    )
  })

  it('of one that waits are only its importance', async () => {
    const { calls } = open(PROFILE, both())
    const events = userEvent.setup()
    await events.click(
      await screen.findByRole('button', { name: /^Rate watched titles/ }),
    )
    const sheet = within(
      await screen.findByRole('dialog', { name: 'Rate watched titles' }),
    )
    expect(sheet.getByText(/^It comes while a watched title/)).toBeVisible()
    expect(sheet.queryByRole('group', { name: 'How often' })).toBeNull()
    await events.click(sheet.getByRole('button', { name: 'High' }))
    expect(
      await sheet.findByRole('button', { name: /^Restore the defaults/ }),
    ).toHaveTextContent('Low importance')
    expect(changes(calls)).toEqual([{ importance: 'high' }])
  })

  it('count the days since the last time, for the sections to come', async () => {
    const { calls } = open(
      PROFILE,
      fakeReminders([
        demoReminder('health.weight', {
          trigger: 'since_last',
          repeat: null,
          days: 7,
        }),
      ]),
    )
    const events = userEvent.setup()
    const sheet = await weight(events)
    await events.click(sheet.getByRole('button', { name: '14 days' }))
    const own = sheet.getByRole('button', { name: 'Another' })
    await waitFor(() => expect(own).toBeEnabled())
    await events.click(own)
    const field = sheet.getByLabelText('Your own number of days')
    expect(field).toHaveValue('14')
    await events.clear(field)
    await events.type(field, '0{Enter}')
    expect(sheet.getByText('Enter a number from 1 to 365.')).toBeVisible()
    await events.clear(field)
    await events.type(field, '10')
    // Nothing is saved while it is typed, only on the way out.
    expect(changes(calls)).toEqual([{ days: 14 }])
    await events.tab()
    await waitFor(() =>
      expect(changes(calls)).toEqual([{ days: 14 }, { days: 10 }]),
    )
  })

  it('cannot be changed without a network', async () => {
    open(PROFILE, both())
    const toggle = await screen.findByRole('switch', { name: 'Weight' })
    act(() => onlineManager.setOnline(false))
    await waitFor(() => expect(toggle).toBeDisabled())
    expect(screen.queryByRole('button', { name: /^Weight/ })).toBeNull()
  })

  it('say when there are none', async () => {
    open(PROFILE, fakeReminders())
    expect(await screen.findByText('No reminders yet')).toBeVisible()
    expect(
      screen.getByRole('link', { name: 'Browse sections' }),
    ).toHaveAttribute('href', '/sections')
  })

  it('say when they did not load, and try again', async () => {
    let ok = false
    open(PROFILE, ({ path, ...request }) =>
      !ok && path.startsWith('/api/v1/reminders')
        ? json(500, { error: { code: 'internal_error' } })
        : both()({ path, ...request }),
    )
    const events = userEvent.setup()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Couldn’t load reminders',
    )
    ok = true
    await events.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('switch', { name: 'Weight' })).toBeVisible()
  })
})

it('every kind has its words', () => {
  const kinds: Record<string, Record<string, object>> = en.kinds
  for (const id of Object.keys(REMINDER_KINDS)) {
    const [section, name] = id.split('.')
    expect(Object.keys(kinds[section][name]), id).toEqual(
      expect.arrayContaining(['name', 'title', 'action']),
    )
  }
})
