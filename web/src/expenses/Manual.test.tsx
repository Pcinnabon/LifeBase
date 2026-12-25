import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoUser, fakeApi } from '@/test/fakeApi'
import {
  ALCOHOL,
  fakeExpenses,
  fakeTransaction,
  GROCERIES,
  sampleExpenses,
  type FakeExpenses,
} from '@/test/fakeExpenses'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
})

function open(
  path = '/expenses/add?manual=',
  changes: Partial<FakeExpenses> = {},
) {
  const calls = fakeApi(
    demoUser(),
    fakeExpenses({ ...sampleExpenses(), ...changes }),
  )
  return { calls, events: userEvent.setup(), ...renderRoute(path) }
}

const field = (name: string) => screen.findByRole('combobox', { name })
const options = () =>
  screen.queryAllByRole('option').map(({ textContent }) => textContent)
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const bodyOf = (calls: ReturnType<typeof fakeApi>, method: string) =>
  calls.findLast((call) => call.method === method)?.body

const manual = (changes = {}) =>
  fakeTransaction(40, {
    source: 'manual',
    cash: true,
    account_name: null,
    account_digits: null,
    ...changes,
  })

describe('writing an expense down', () => {
  it('offers places and items, and their usual category', async () => {
    const { calls, events } = open()
    await events.type(await screen.findByLabelText('Sum'), '900')
    const where = await field('Where')
    await events.click(where)
    await waitFor(() => expect(options()).toContain('Birch'))
    await events.type(where, 'bir')
    expect(options()).toEqual(['Birch'])
    await events.click(screen.getByRole('option', { name: 'Birch' }))
    expect(where).toHaveValue('Birch')
    expect(options()).toEqual([])
    expect(button('Groceries')).toHaveAttribute('aria-pressed', 'true')

    // What it was for says more than where; the keyboard is enough.
    const what = await field('What for')
    await events.type(what, 'wine')
    expect(options()).toEqual(['Red wine'])
    await events.keyboard('{ArrowDown}')
    expect(screen.getByRole('option', { name: 'Red wine' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await events.keyboard('{Enter}')
    expect(what).toHaveValue('Red wine')
    expect(button('Alcohol')).toHaveAttribute('aria-pressed', 'true')
    await events.click(button('Save'))
    await waitFor(() =>
      expect(bodyOf(calls, 'POST')).toMatchObject({
        name: 'Birch',
        item: 'Red wine',
        category_id: ALCOHOL.id,
      }),
    )
  })

  it('goes without a place, and a new item is offered the next time', async () => {
    const { calls, events, router } = open()
    await events.type(await screen.findByLabelText('Sum'), '900')
    const what = await field('What for')
    await events.type(what, 'Coffee')
    expect(options()).toEqual([])
    expect(
      await screen.findByText('New: it will be among the suggestions.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Can be left empty.')).toBeInTheDocument()
    // The member's own choice stays, whatever is typed after it.
    await events.click(button('Groceries'))
    await events.click(button('Save'))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/expenses'),
    )
    expect(bodyOf(calls, 'POST')).toMatchObject({
      name: '',
      item: 'Coffee',
      category_id: GROCERIES.id,
    })

    expect(await screen.findByText('Categories')).toBeInTheDocument()
    await router.navigate('/expenses/add?manual=')
    await events.type(await field('What for'), 'COF')
    await waitFor(() => expect(options()).toEqual(['Coffee']))
    // Not chosen, typed to the end: still the one that is known.
    await events.type(await field('What for'), 'FEE')
    expect(
      screen.queryByText('New: it will be among the suggestions.'),
    ).not.toBeInTheDocument()

    await router.navigate('/expenses/transactions')
    expect(
      await screen.findByRole('button', { name: /^Coffee.*−₸900/ }),
    ).toBeInTheDocument()
    await router.navigate('/expenses/products')
    expect(
      await screen.findByRole('link', { name: /Coffee.*1 purchase.*₸900/ }),
    ).toBeInTheDocument()
  })

  it('asks about income in its own words', async () => {
    const { events } = open('/expenses/add?manual=', {
      transactions: [
        manual({ kind: 'income', amount_minor: 5000, name: 'Granny' }),
      ],
    })
    await events.click(await screen.findByRole('button', { name: 'Income' }))
    await events.click(await field('From whom'))
    await waitFor(() => expect(options()).toEqual(['Granny']))
    // The arrows go round through the field itself.
    await events.keyboard('{ArrowUp}')
    expect(screen.getByRole('option', { name: 'Granny' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await events.keyboard('{ArrowUp}')
    expect(
      screen.queryByRole('option', { selected: true }),
    ).not.toBeInTheDocument()
    await events.tab()
    expect(options()).toEqual([])
    expect(await field('What for')).toBeInTheDocument()
  })
})

describe('correcting one', () => {
  it('changes the item and the place apart', async () => {
    const { calls, events } = open('/expenses/transactions', {
      transactions: [manual({ name: '', item: 'Coffee' })],
      products: [{ id: 'p', name: 'Coffee', category_id: null }],
    })
    await events.click(await screen.findByRole('button', { name: /^Coffee/ }))
    const sheet = within(await screen.findByRole('dialog'))
    const what = sheet.getByRole('combobox', { name: 'What for' })
    expect(what).toHaveValue('Coffee')
    expect(sheet.getByRole('combobox', { name: 'Where' })).toHaveValue('')
    await events.clear(what)
    expect(sheet.getByText('Say what for or where.')).toBeInTheDocument()
    await events.type(what, 'Latte')
    await events.type(sheet.getByRole('combobox', { name: 'Where' }), 'Kiosk')
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByRole('button', { name: /^Kiosk.*Latte/ }),
    ).toBeInTheDocument()
    expect(bodyOf(calls, 'PATCH')).toMatchObject({
      name: 'Kiosk',
      item: 'Latte',
    })
  })
})
