import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { hideToast } from '@/components/toastStore'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { fakeExpenses } from '@/test/fakeExpenses'
import { combine } from '@/test/fakePrograms'
import { demoReminder, fakeReminders } from '@/test/fakeReminders'
import { renderRoute } from '@/test/render'

afterEach(() => {
  for (let id = 0; id < 50; id += 1) hideToast(id)
  vi.unstubAllGlobals()
})

const statement = demoReminder('expenses.statement', {
  repeat: 'monthly',
  repeats: ['weekly', 'biweekly', 'monthly'],
  starts_on: '2024-01-01',
  next_on: '2026-04-01',
})
const receipts = demoReminder('expenses.receipts', {
  trigger: 'since_last',
  days: 7,
  repeat: null,
  repeats: [],
  starts_on: null,
})

function open(path: string, words = {}) {
  const user = demoUser({
    enabled_sections: ['expenses'],
    completed_section_setups: ['expenses'],
  })
  const calls = fakeApi(
    user,
    combine(fakeReminders([statement, receipts], words), fakeExpenses()),
  )
  return { calls, ...renderRoute(path) }
}

it('Today asks for a statement and for receipts, and never tells the sum', async () => {
  open('/', {
    'expenses.statement': { due_on: '2026-03-01', last_on: '2026-02-01' },
    'expenses.receipts': { last_on: '2026-02-20' },
  })
  expect(
    await screen.findByRole('heading', { name: 'Upload a statement' }),
  ).toBeVisible()
  expect(screen.getByText('The last one was uploaded February 1')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Upload' })).toHaveAttribute(
    'href',
    '/expenses/upload',
  )
  const row = screen.getByRole('link', { name: /^Add new receipts/ })
  expect(row).toHaveAttribute('href', '/expenses/add')
  expect(row).toHaveTextContent('The last one was added 12 days ago')
})

it('a member without receipts is not told that they are late', async () => {
  open('/', { 'expenses.receipts': { last_on: null, due_on: null } })
  expect(
    await screen.findByRole('link', { name: /^Add the first receipt/ }),
  ).toBeVisible()
})

it('the section shows the settings of its own reminders', async () => {
  const { calls } = open('/expenses/reminders')
  const events = userEvent.setup()
  await events.click(
    await screen.findByRole('switch', { name: 'New receipts' }),
  )
  expect(await screen.findByText('Off')).toBeVisible()
  await events.click(
    screen.getByRole('button', { name: /^Upload a statement/ }),
  )
  const sheet = within(await screen.findByRole('dialog'))
  // Nobody has a new statement every day.
  expect(sheet.queryByRole('button', { name: 'Day' })).toBeNull()
  // Every choice is saved at once.
  await events.click(sheet.getByRole('button', { name: 'Week' }))
  expect(await screen.findByText('Every week · next on April 1')).toBeVisible()
  expect(
    calls.filter(({ method }) => method === 'PATCH').map(({ body }) => body),
  ).toEqual([{ enabled: false }, { repeat: 'weekly', starts_on: '2026-04-01' }])
})

it('the wait for new receipts is chosen in words or typed in', async () => {
  const { calls } = open('/expenses/reminders')
  const events = userEvent.setup()
  const saved = () =>
    calls.filter(({ method }) => method === 'PATCH').at(-1)?.body
  const window = async () => {
    await events.click(
      await screen.findByRole('button', { name: /^New receipts/ }),
    )
    return within(await screen.findByRole('dialog'))
  }
  expect(
    await screen.findByText('After 7 days without a receipt'),
  ).toBeVisible()
  const sheet = await window()
  expect(
    sheet.getByRole('group', {
      name: 'Remind me after no receipts for',
    }),
  ).toBeVisible()
  expect(sheet.getByRole('button', { name: '7 days' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(sheet.getByText(/^The count goes from the last receipt/)).toBeVisible()
  await events.click(sheet.getByRole('button', { name: '14 days' }))
  expect(
    await screen.findByText('After 14 days without a receipt'),
  ).toBeVisible()
  expect(saved()).toEqual({ days: 14 })

  await events.click(sheet.getByRole('button', { name: 'Another' }))
  const field = sheet.getByLabelText('Your own number of days')
  await events.clear(field)
  await events.type(field, '400{Enter}')
  expect(sheet.getByText('Enter a number from 1 to 365.')).toBeVisible()
  expect(saved()).toEqual({ days: 14 })
  await events.clear(field)
  await events.type(field, '5{Enter}')
  expect(
    await screen.findByText('After 5 days without a receipt'),
  ).toBeVisible()
  expect(saved()).toEqual({ days: 5 })
})
