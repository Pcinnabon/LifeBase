import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UserResponse } from '@/api/generated'
import { hideToast } from '@/components/toastStore'
import en from '@/locales/en/reminders.json'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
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
import { dayText } from './useReminderWords'

afterEach(() => {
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

const both = () => fakeReminders([demoWaiting(), demoReminder()])

/** The rows of the block of reminders. */
async function block() {
  const title = await screen.findByRole('heading', { name: 'Reminders' })
  return within(title.closest('section')!)
}

describe('on Today', () => {
  it('they stand under the workout', async () => {
    open('/', both(), fakeWorkouts([demoToday()]))
    const rows = await block()
    expect(screen.getByRole('heading', { name: 'Upper body A' })).toBeVisible()
    expect(rows.getByRole('button', { name: /^Log weight/ })).toHaveTextContent(
      'Last recorded yesterday',
    )
    expect(rows.getByRole('button', { name: /^Rate what/ })).toHaveTextContent(
      '2 without a rating',
    )
  })

  it('one that can wait never leads the day', async () => {
    open('/', fakeReminders([demoWaiting()]))
    const rows = await block()
    expect(rows.getByText('Rate what you watched')).toBeVisible()
    expect(screen.queryByText('All done for today')).not.toBeInTheDocument()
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
      rows.getByRole('button', { name: 'Reminder “Log weight”' }),
    )
    await events.click(
      await screen.findByRole('menuitem', { name: 'Remind me in a week' }),
    )
    expect(await screen.findByText('We’ll remind you March 11')).toBeVisible()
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
      await screen.findByRole('menuitem', { name: 'Switch off' }),
    )
    // For a daily one it would be the same as tomorrow.
    expect(screen.queryByRole('menuitem', { name: /^Skip/ })).toBeNull()
    expect(await screen.findByText('Reminder switched off')).toBeVisible()
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Log weight' })).toBeNull(),
    )
    expect(calls.find(({ method }) => method === 'PATCH')).toMatchObject({
      path: '/api/v1/reminders/health.weight',
      body: { enabled: false },
    })
  })

  it('a record can be left alone for good', async () => {
    const { calls } = open(
      '/',
      fakeReminders(
        [demoReminder('watchlist.unrated', { trigger: 'records' })],
        { 'watchlist.unrated': { ref: 'demo:1', title: 'Milk', due_on: null } },
      ),
    )
    const events = userEvent.setup()
    expect(await screen.findByRole('heading', { name: 'Milk' })).toBeVisible()
    await events.click(screen.getByRole('button', { name: 'Not now' }))
    await events.click(
      await screen.findByRole('menuitem', {
        name: 'Stop reminding me of this',
      }),
    )
    expect(
      await screen.findByText('We won’t remind you of this again'),
    ).toBeVisible()
    expect(calls.find(({ method }) => method === 'PUT')?.body).toEqual({
      answer: 'mute',
      ref: 'demo:1',
    })
  })

  it('an answer that did not get through says why and can be sent again', async () => {
    open('/', both(), fakeWorkouts([demoToday()]))
    const events = userEvent.setup()
    const rows = await block()
    await events.click(
      rows.getByRole('button', { name: 'Reminder “Log weight”' }),
    )
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(json(500, { error: { code: 'internal_error' } })),
      ),
    )
    await events.click(
      await screen.findByRole('menuitem', { name: 'Remind me tomorrow' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong',
    )
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible()
    expect(rows.getByText('Last recorded yesterday')).toBeVisible()
  })

  it('a repeating one can be skipped or moved from its menu', async () => {
    const { calls } = open(
      '/',
      fakeReminders([
        demoReminder('health.weight', {
          repeat: 'weekly',
          starts_on: '2026-02-02',
          next_on: '2026-03-09',
        }),
      ]),
      fakeWorkouts([demoToday()]),
    )
    const events = userEvent.setup()
    const rows = await block()
    const menu = () =>
      events.click(rows.getByRole('button', { name: 'Reminder “Log weight”' }))
    await menu()
    await events.click(await screen.findByRole('menuitem', { name: 'Adjust' }))
    expect(await screen.findByLabelText('When to remind')).toHaveValue(
      '2026-03-09',
    )
    await events.click(screen.getByRole('button', { name: 'Cancel' }))
    await menu()
    await events.click(
      await screen.findByRole('menuitem', { name: 'Skip this time' }),
    )
    expect(await screen.findByText('We’ll remind you March 11')).toBeVisible()
    expect(calls.find(({ method }) => method === 'PUT')?.body).toEqual({
      answer: 'skip',
      ref: '',
    })
  })
})

describe('the settings in the profile', () => {
  const statement = demoReminder('health.weight', {
    repeat: 'monthly',
    starts_on: '2024-01-01',
    next_on: '2026-04-01',
  })

  it('name every reminder with its rule and a switch, by how it comes', async () => {
    const { calls } = open('/profile/reminders', both())
    const events = userEvent.setup()
    const weight = await screen.findByRole('switch', { name: 'Weight' })
    expect(weight).toBeChecked()
    const under = (title: string) =>
      within(screen.getByRole('heading', { name: title }).closest('section')!)
    expect(under('On a schedule').getByText('Health · Every day')).toBeVisible()
    expect(
      under('After an event').getByText(/While something waits for you/),
    ).toBeVisible()
    await events.click(weight)
    expect(await screen.findByText('Health · Off')).toBeVisible()
    expect(weight).not.toBeChecked()
    // Nothing to set while it is off.
    expect(screen.queryByRole('button', { name: /^Weight/ })).toBeNull()
    expect(calls.at(-1)?.path).toMatch(/^\/api\/v1\/reminders/)
  })

  it('turn a daily one into a weekly one and back', async () => {
    const { calls } = open('/profile/reminders', both())
    const events = userEvent.setup()
    const window = async () =>
      events.click(await screen.findByRole('button', { name: /^Weight/ }))
    const saved = () =>
      calls.filter(({ method }) => method === 'PATCH').at(-1)?.body
    await window()
    // A daily one has no date to choose.
    expect(await screen.findByText(/quiet until tomorrow/)).toBeVisible()
    expect(screen.queryByLabelText('When to remind')).toBeNull()
    await events.click(screen.getByRole('button', { name: 'Week' }))
    const date = screen.getByLabelText('When to remind')
    await events.clear(date)
    await events.type(date, '2026-03-09')
    await events.click(screen.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByText('Health · Every week · March 9'),
    ).toBeVisible()
    expect(saved()).toEqual({ repeat: 'weekly', starts_on: '2026-03-09' })
    await window()
    await events.click(await screen.findByRole('button', { name: 'Day' }))
    await events.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Health · Every day')).toBeVisible()
    expect(saved()).toEqual({ repeat: 'daily', starts_on: REMINDER_TODAY })
  })

  it('move a repeating one to another date and rhythm', async () => {
    const { calls } = open('/profile/reminders', fakeReminders([statement]))
    const events = userEvent.setup()
    await events.click(await screen.findByRole('button', { name: /^Weight/ }))
    const date = await screen.findByLabelText('When to remind')
    expect(date).toHaveValue('2026-04-01')
    expect(date).toHaveAttribute('min', REMINDER_TODAY)
    expect(screen.getByText('Then every month on day 1.')).toBeVisible()
    await events.clear(date)
    await events.type(date, '2026-03-31')
    expect(screen.getByText(/on the last day of a shorter/)).toBeVisible()
    await events.click(screen.getByRole('button', { name: '2 weeks' }))
    expect(screen.getByText(/Then every two weeks/)).toBeVisible()
    await events.click(screen.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByText('Health · Every two weeks · March 31'),
    ).toBeVisible()
    expect(calls.find(({ method }) => method === 'PATCH')?.body).toEqual({
      repeat: 'biweekly',
      starts_on: '2026-03-31',
    })
  })

  it('refuse a date that has passed', async () => {
    open('/profile/reminders', fakeReminders([statement]))
    const events = userEvent.setup()
    await events.click(await screen.findByRole('button', { name: /^Weight/ }))
    const date = await screen.findByLabelText('When to remind')
    await events.clear(date)
    await events.type(date, '2026-03-03')
    expect(screen.getByText('Choose today or a later day.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('say when there are none', async () => {
    open('/profile/reminders', fakeReminders())
    expect(
      await screen.findByText('Reminders come with the sections.'),
    ).toBeVisible()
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

it('names the nearest days', () => {
  const day = (iso: string) => dayText(iso, '2026-03-01', 'en')
  expect(
    ['2026-02-28', '2026-03-01', '2026-03-02', '2026-03-05', '2025-03-01'].map(
      day,
    ),
  ).toEqual(['yesterday', 'today', 'tomorrow', 'March 5', 'March 1, 2025'])
})
