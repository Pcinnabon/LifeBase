import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '@/test/fakeApi'
import { CAFES, fakeCategory, fakeTransaction } from '@/test/fakeExpenses'
import {
  button,
  changesOf,
  findButton,
  findTitle,
  openExpenses,
} from '@/test/openExpenses'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const PAGE = '/expenses/questions'
const ANNA = 'Transfer to “Anna K”: count it as spending?'
const KIOSK = 'What do you buy at “KIOSK”?'

const toAnna = (number: number, date: string, amount_minor: number) =>
  fakeTransaction(number, {
    name: 'Anna K',
    key: 'to:anna k',
    kind: 'transfer',
    review: 'person',
    date,
    amount_minor,
  })

describe('questions', () => {
  it('ask one by one: a transfer first, then a shop', async () => {
    const { calls, events, router } = openExpenses(PAGE)
    expect(await findTitle(ANNA)).toBeInTheDocument()
    expect(screen.getByText('1 of 2')).toBeInTheDocument()
    expect(screen.getByText('−₸400 · December 19')).toBeInTheDocument()
    // Nothing is chosen for the member, and there is nothing to remember yet.
    expect(button('Save')).toBeDisabled()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    await events.click(button(/^No, do not count it/))
    expect(
      screen.getByText(/counts neither as spending nor as income/),
    ).toBeInTheDocument()
    // A person is not remembered unless the member says so.
    expect(screen.getByRole('switch')).not.toBeChecked()
    expect(screen.getByText('I’ll ask again next time.')).toBeInTheDocument()
    await events.click(button('Save'))

    expect(await findTitle(KIOSK)).toBeInTheDocument()
    expect(screen.getByText('2 of 2')).toBeInTheDocument()
    // A shop is.
    expect(screen.getByRole('switch')).toBeChecked()
    expect(screen.getByText('−₸500')).toBeInTheDocument()
    expect(
      screen.getByText('On the statement: KIOSK 7 ALMATY KZ'),
    ).toBeInTheDocument()
    expect(button('Without a category')).toHaveAttribute('aria-pressed', 'true')
    expect(button('Save')).toBeEnabled()
    await events.click(button('Cafes and restaurants'))
    const name = screen.getByLabelText('What to call it')
    await events.clear(name)
    expect(button('Save')).toBeDisabled()
    await events.type(name, 'Kiosk')
    await events.click(button('Save'))

    expect(await findTitle('All sorted')).toBeInTheDocument()
    expect(
      await screen.findByText('December is counted in full: ₸7,000.'),
    ).toBeInTheDocument()
    expect(changesOf(calls).map(({ body }) => body)).toEqual([
      {
        key: 'to:anna k',
        kind: 'transfer',
        category_id: null,
        name: null,
        note: null,
        remember: false,
        transaction_id: null,
      },
      {
        key: 'shop:kiosk',
        kind: 'expense',
        category_id: CAFES.id,
        name: 'Kiosk',
        note: null,
        remember: true,
        transaction_id: null,
      },
    ])
    await events.click(
      screen.getByRole('link', { name: 'To December’s overview' }),
    )
    expect(router.state.location.search).toBe('?month=2026-12')
  })

  it('lead back to an answer, which can be read and changed', async () => {
    const { calls, events, data } = openExpenses(PAGE)
    await findTitle(ANNA)
    // Nothing is before the first question.
    expect(
      screen.queryByRole('button', { name: 'Previous' }),
    ).not.toBeInTheDocument()
    await events.click(button(/^Yes, it is spending/))
    await events.type(screen.getByLabelText('What for'), 'Lunch')
    await events.click(button('Cafes and restaurants'))
    await events.click(button('Save'))
    await findTitle(KIOSK)
    // No message covers the next question.
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    await events.click(button('Previous'))
    expect(await findTitle(ANNA)).toBeInTheDocument()
    expect(screen.getByText('1 of 2')).toBeInTheDocument()
    expect(button(/^Yes, it is spending/)).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(button('Cafes and restaurants')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByLabelText('What for')).toHaveValue('Lunch')
    // Only looked at: nothing is sent, whichever button leads on.
    await events.click(button('Next'))
    await findTitle(KIOSK)
    await events.click(button('Previous'))
    await events.click(button('Save'))
    await findTitle(KIOSK)
    expect(changesOf(calls)).toHaveLength(1)

    await events.click(button('Previous'))
    await events.clear(screen.getByLabelText('What for'))
    await events.click(button('Save'))
    expect(await findTitle(KIOSK)).toBeInTheDocument()
    expect(screen.getByText('2 of 2')).toBeInTheDocument()
    expect(changesOf(calls).map(({ method }) => method)).toEqual([
      'POST',
      'DELETE',
      'POST',
    ])
    expect(changesOf(calls)[2].body).toMatchObject({
      kind: 'expense',
      category_id: CAFES.id,
      note: '',
    })
    const anna = data.transactions.find(({ key }) => key === 'to:anna k')
    expect(anna).toMatchObject({ kind: 'expense', note: null })
  })

  it('lead back over several questions and from the end', async () => {
    const { events } = openExpenses(PAGE)
    await findTitle(ANNA)
    await events.click(button(/^No, do not count it/))
    await events.click(button('Skip'))
    await findTitle(KIOSK)
    await events.click(button('Cafes and restaurants'))
    await events.click(button('Save'))
    await findTitle('The rest can wait')

    await events.click(button('Previous'))
    await findTitle(KIOSK)
    expect(button('Cafes and restaurants')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await events.click(button('Previous'))
    // It was put off, not answered: what was chosen is still there.
    await findTitle(ANNA)
    expect(button(/^No, do not count it/)).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await events.click(button('Save'))
    await findTitle(KIOSK)
    await events.click(button('Next'))
    expect(await findTitle('All sorted')).toBeInTheDocument()
  })

  it('ask about each one also after they had one answer', async () => {
    const { calls, events } = openExpenses(PAGE, {
      transactions: [
        toAnna(1, '2026-12-20', -10000),
        toAnna(2, '2026-12-12', -20000),
      ],
    })
    await findTitle('2 transfers to “Anna K”: count them as spending?')
    await events.click(button(/^No, do not count it/))
    await events.click(button('Save'))
    await findTitle('All sorted')
    await events.click(button('Previous'))
    await events.click(button(/^They differ/))
    expect(await screen.findByText('−₸100 · December 20')).toBeInTheDocument()
    expect(await screen.findByText('1 of 2')).toBeInTheDocument()
    await events.click(button(/^No, do not count it/))
    await events.click(button('Save'))
    expect(await screen.findByText('−₸200 · December 12')).toBeInTheDocument()
    expect(changesOf(calls).map(({ method }) => method)).toEqual([
      'POST',
      'DELETE',
      'POST',
    ])
  })

  it('keep the old answer when it could not be changed', async () => {
    const { calls, events, data } = openExpenses(
      PAGE,
      {},
      {
        before: ({ method }) =>
          method === 'DELETE'
            ? json(500, { error: { code: 'internal_error' } })
            : undefined,
      },
    )
    await findTitle(ANNA)
    await events.click(button(/^No, do not count it/))
    await events.click(button('Save'))
    await findTitle(KIOSK)
    await events.click(button('Previous'))
    await events.click(screen.getByRole('switch'))
    await events.click(button('Save'))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The answer was not saved. Check your connection and try again.',
    )
    expect(await findTitle(ANNA)).toBeInTheDocument()
    expect(changesOf(calls).map(({ method }) => method)).toEqual([
      'POST',
      'DELETE',
    ])
    expect(
      data.transactions.find(({ key }) => key === 'to:anna k')?.review,
    ).toBeNull()
  })

  it('ask about each transfer when they differ', async () => {
    const { calls, events } = openExpenses(PAGE, {
      transactions: [
        toAnna(1, '2026-12-20', -10000),
        toAnna(2, '2026-12-12', -20000),
        toAnna(3, '2026-12-02', -30000),
      ],
    })
    expect(
      await findTitle('3 transfers to “Anna K”: count them as spending?'),
    ).toBeInTheDocument()
    expect(screen.getByText('−₸600 in December')).toBeInTheDocument()
    expect(screen.getByText('December 12')).toBeInTheDocument()
    await events.click(button(/^They differ/))

    expect(await findTitle(ANNA)).toBeInTheDocument()
    expect(screen.getByText('1 of 3')).toBeInTheDocument()
    expect(screen.getByText('−₸100 · December 20')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /^They differ/ }),
    ).not.toBeInTheDocument()
    await events.click(button(/^No, do not count it/))
    // One of several says nothing about the others.
    expect(screen.getByRole('switch')).not.toBeChecked()
    await events.click(button('Save'))
    expect(await screen.findByText('2 of 3')).toBeInTheDocument()
    expect(screen.getByText('−₸200 · December 12')).toBeInTheDocument()
    expect(changesOf(calls)[0].body).toMatchObject({
      remember: false,
      transaction_id: fakeTransaction(1, {}).id,
    })
  })

  it('show the whole words of the statement before any answer', async () => {
    const words = (phone: string) =>
      `Payer: Alex T. Payee: Another Bank Purpose: Name: Anna K.. Phone: ${phone}`
    const { events } = openExpenses(PAGE, {
      transactions: [
        { ...toAnna(1, '2026-12-20', -10000), details: words('0001') },
        { ...toAnna(2, '2026-12-12', -20000), details: words('0002') },
      ],
    })
    await findTitle('2 transfers to “Anna K”: count them as spending?')
    expect(screen.getByText(words('0001'))).toBeInTheDocument()
    expect(screen.getByText(words('0002'))).toBeInTheDocument()

    // Apart, each has its own words, line by line.
    await events.click(button(/^They differ/))
    expect(await screen.findByText('1 of 2')).toBeInTheDocument()
    expect(screen.getAllByRole('term').map((one) => one.textContent)).toEqual([
      'Payer: ',
      'Payee: ',
      'Purpose: Name: ',
      'Phone: ',
    ])
    expect(screen.getByText('Anna K..')).toBeInTheDocument()
    expect(screen.getByText('0001')).toBeInTheDocument()
    await events.click(button('Skip'))
    expect(await screen.findByText('0002')).toBeInTheDocument()
    expect(screen.queryByText('0001')).not.toBeInTheDocument()
  })

  it('let a shop stay without a category', async () => {
    const { calls, events } = openExpenses(PAGE, {
      transactions: [
        fakeTransaction(1, {
          name: 'KIOSK',
          key: 'shop:kiosk',
          review: 'merchant',
        }),
      ],
    })
    await findTitle(KIOSK)
    await events.click(button('Save'))
    expect(await findTitle('All sorted')).toBeInTheDocument()
    expect(changesOf(calls)[0].body).toMatchObject({
      key: 'shop:kiosk',
      kind: 'expense',
      category_id: null,
    })
  })

  it('ask what a transfer was for: it cannot stay without a category', async () => {
    const { events } = openExpenses(PAGE)
    await findTitle(ANNA)
    await events.click(button(/^Yes, it is spending/))
    expect(
      screen.queryByRole('button', { name: 'Without a category' }),
    ).not.toBeInTheDocument()
    expect(button('Save')).toBeDisabled()
  })

  it('open the purchases of a shop: days, sums and the words of the bank', async () => {
    const at = (number: number, date: string, amount_minor: number) =>
      fakeTransaction(number, {
        name: 'KIOSK',
        key: 'shop:kiosk',
        review: 'merchant',
        date,
        amount_minor,
        details: `KIOSK ${number} ALMATY KZ`,
      })
    const { events } = openExpenses(PAGE, {
      transactions: [at(1, '2026-12-22', -30000), at(2, '2026-12-20', -20000)],
    })
    await findTitle(KIOSK)
    const toggle = button('2 transactions')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('December 20')).not.toBeInTheDocument()
    await events.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    for (const text of [
      'December 22',
      '−₸300',
      'KIOSK 1 ALMATY KZ',
      'December 20',
      '−₸200',
      'KIOSK 2 ALMATY KZ',
    ])
      expect(screen.getByText(text)).toBeInTheDocument()
    await events.click(toggle)
    expect(screen.queryByText('December 20')).not.toBeInTheDocument()
    expect(
      screen.getByText('On the statement: KIOSK 1 ALMATY KZ'),
    ).toBeInTheDocument()
  })

  it('say once what is the same on every line of the statement', async () => {
    openExpenses(PAGE, {
      transactions: [
        { ...toAnna(1, '2026-12-20', -10000), details: 'TRANSFER ANNA' },
        { ...toAnna(2, '2026-12-12', -20000), details: 'TRANSFER ANNA' },
      ],
    })
    expect(
      await screen.findByText('On the statement: TRANSFER ANNA'),
    ).toBeInTheDocument()
    expect(screen.queryByText('TRANSFER ANNA')).not.toBeInTheDocument()
  })

  it('show the first of many transfers, and the rest on demand', async () => {
    const { events } = openExpenses(PAGE, {
      transactions: Array.from({ length: 7 }, (_, index) =>
        toAnna(index + 1, `2026-1${index % 2}-0${index + 1}`, -10000),
      ),
    })
    // In two months: their number instead of a month.
    expect(
      await screen.findByText('−₸700 · 7 transactions'),
    ).toBeInTheDocument()
    expect(screen.getAllByText('−₸100')).toHaveLength(5)
    await events.click(button('Show more'))
    expect(screen.getAllByText('−₸100')).toHaveLength(7)
  })

  it('let a shop be no spending at all', async () => {
    const { events } = openExpenses(PAGE)
    await events.click(await findButton('Skip'))
    await findTitle(KIOSK)
    await events.click(button('This is not spending'))
    expect(button(/^No, do not count it/)).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.queryByLabelText('What to call it')).not.toBeInTheDocument()
    expect(button('Save')).toBeEnabled()
  })

  it('ask what the money that came was', async () => {
    const { calls, events } = openExpenses(PAGE, {
      transactions: [
        fakeTransaction(1, {
          name: 'Oleg',
          key: 'from:oleg',
          kind: 'transfer',
          review: 'sender',
          amount_minor: 500000,
        }),
      ],
    })
    expect(
      await findTitle('What is the money from “Oleg”?'),
    ).toBeInTheDocument()
    expect(screen.getByText('+₸5,000 · Today')).toBeInTheDocument()
    await events.click(button(/^A refund/))
    // It lowers the spending of a category: which one?
    expect(screen.getByRole('group', { name: 'Category' })).toBeInTheDocument()
    expect(button('Save')).toBeDisabled()
    await events.click(button(/^Income/))
    expect(screen.getByRole('switch')).not.toBeChecked()
    await events.click(button('Save'))
    expect(await findTitle('All sorted')).toBeInTheDocument()
    expect(changesOf(calls)[0].body).toMatchObject({
      kind: 'income',
      remember: false,
    })
  })

  it('count cash at once or not at all', async () => {
    const other = fakeCategory(9, 'other')
    const { calls, events } = openExpenses(PAGE, {
      categories: [CAFES, other],
      transactions: [
        fakeTransaction(1, {
          name: 'Cash',
          key: 'cash:',
          kind: 'transfer',
          review: 'cash',
          cash: true,
          date: '2026-12-23',
        }),
      ],
    })
    expect(
      await findTitle('Cash withdrawal: count it as spending?'),
    ).toBeInTheDocument()
    expect(screen.getByText('−₸1,000 · Yesterday')).toBeInTheDocument()
    expect(button(/^No, I’ll write purchases down/)).toBeInTheDocument()
    await events.click(button(/^Yes, the whole sum/))
    // Nobody knows what it was spent on: there is nothing to choose.
    expect(
      screen.queryByRole('group', { name: 'Category' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('switch')).not.toBeChecked()
    await events.click(button('Save'))
    expect(await findTitle('All sorted')).toBeInTheDocument()
    expect(changesOf(calls)[0].body).toMatchObject({
      kind: 'expense',
      category_id: null,
    })
  })

  it('can wait, and there is a way back to them', async () => {
    const { events } = openExpenses(PAGE)
    await findTitle(ANNA)
    await events.click(button('Skip'))
    await findTitle(KIOSK)
    await events.click(button('Skip'))
    expect(await findTitle('The rest can wait')).toBeInTheDocument()
    expect(
      screen.getByText(/^2 questions wait in the overview/),
    ).toBeInTheDocument()
    await events.click(button('Back to the questions'))
    expect(await findTitle(ANNA)).toBeInTheDocument()
  })

  it('keep the answer on the screen when it was not saved', async () => {
    const { events } = openExpenses(
      PAGE,
      {},
      {
        before: ({ method }) =>
          method === 'POST' ? Promise.reject(new Error('offline')) : undefined,
      },
    )
    await findTitle(ANNA)
    await events.click(button(/^No, do not count it/))
    await events.click(button('Save'))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The answer was not saved. Check your connection and try again.',
    )
    expect(button(/^No, do not count it/)).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('say when they did not load', async () => {
    const { events } = openExpenses(
      PAGE,
      {},
      {
        before: ({ path }) =>
          path.includes('/questions')
            ? json(500, { error: { code: 'internal_error' } })
            : undefined,
      },
    )
    await events.click(await findButton('Try again'))
    expect(await findButton('Try again')).toBeInTheDocument()
  })
})

describe('answers', () => {
  const RULES = '/expenses/rules'

  it('change the past purchases only when the member says so', async () => {
    const { calls, events } = openExpenses(RULES)
    await events.click(await findButton(/Birch.*Groceries/))
    let sheet = within(await screen.findByRole('dialog'))
    expect(
      sheet.getByText('Answered on November 12. It has sorted 2 transactions.'),
    ).toBeInTheDocument()
    expect(sheet.getByRole('button', { name: 'Save' })).toBeDisabled()
    await events.click(
      sheet.getByRole('button', { name: 'Cafes and restaurants' }),
    )
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    const asked = within(await screen.findByRole('alertdialog'))
    expect(
      asked.getByText(
        '2 purchases at Birch are in Groceries. New ones go to Cafes and restaurants either way.',
      ),
    ).toBeInTheDocument()
    await events.click(
      asked.getByRole('button', { name: 'Change 2 purchases' }),
    )
    expect(await screen.findByText('2 purchases changed')).toBeInTheDocument()

    await events.click(await findButton(/Birch.*Cafes/))
    sheet = within(await screen.findByRole('dialog'))
    await events.click(sheet.getByRole('button', { name: 'Groceries' }))
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await events.click(await findButton('Only new ones'))
    expect(await findButton(/Birch.*Groceries/)).toBeInTheDocument()
    expect(changesOf(calls).map(({ body }) => body)).toMatchObject([
      { kind: 'expense', category_id: CAFES.id, past: true },
      { kind: 'expense', past: false },
    ])
  })

  it('can take the category off a shop', async () => {
    const { calls, events } = openExpenses(RULES)
    await events.click(await findButton(/Birch.*Groceries/))
    const sheet = within(await screen.findByRole('dialog'))
    await events.click(
      sheet.getByRole('button', { name: 'Without a category' }),
    )
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await events.click(await findButton('Only new ones'))
    expect(await findButton(/Birch.*Without a category/)).toBeInTheDocument()
    expect(changesOf(calls)[0].body).toMatchObject({
      kind: 'expense',
      category_id: null,
    })
  })

  it('about a person say whether the money counts', async () => {
    const { calls, events } = openExpenses(RULES, {
      rules: [
        {
          id: 'anna',
          about: 'person',
          key: 'to:anna k',
          name: 'Anna K',
          kind: 'transfer',
          category_id: null,
          answered_at: '2026-12-20T10:00:00Z',
        },
      ],
      transactions: [
        { ...toAnna(1, '2026-12-20', -10000), details: 'PHONE 0001' },
        {
          ...toAnna(2, '2026-12-12', -20000),
          key: 'to:anna k 0002',
          details: 'PHONE 0002',
        },
      ],
    })
    await events.click(await findButton(/Anna K.*Not counted/))
    const sheet = within(await screen.findByRole('dialog'))
    // Who it was, in the words of the bank.
    expect(
      await sheet.findByText('On the statement: PHONE 0001'),
    ).toBeInTheDocument()
    expect(sheet.getByText('−₸100')).toBeInTheDocument()
    expect(sheet.queryByText('−₸200')).not.toBeInTheDocument()
    await events.click(
      sheet.getByRole('button', { name: /^Yes, it is spending/ }),
    )
    // Spending needs a category.
    expect(sheet.getByRole('button', { name: 'Save' })).toBeDisabled()
    await events.click(sheet.getByRole('button', { name: 'Groceries' }))
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    // Nothing holds the old answer: there is nothing to ask about.
    expect(await screen.findByText('Saved')).toBeInTheDocument()
    expect(changesOf(calls)[0].body).toMatchObject({
      kind: 'expense',
      past: false,
    })
  })

  it('ask before losing a change, and can be forgotten', async () => {
    const { events } = openExpenses(RULES)
    await events.click(await findButton(/Birch/))
    let sheet = within(await screen.findByRole('dialog'))
    await events.click(sheet.getByRole('button', { name: 'Alcohol' }))
    await events.click(sheet.getByRole('button', { name: 'Cancel' }))
    expect(
      await screen.findByText('The answer is not saved yet.'),
    ).toBeInTheDocument()
    await events.click(button(/Don.t save/))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )

    await events.click(await findButton(/Birch/))
    sheet = within(await screen.findByRole('dialog'))
    await events.click(sheet.getByRole('button', { name: 'Forget the answer' }))
    const asked = within(await screen.findByRole('alertdialog'))
    await events.click(asked.getByRole('button', { name: 'Forget' }))
    expect(await findTitle('No answers yet')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'To the overview' }),
    ).toBeInTheDocument()
  })

  it('are searched, and the search stays when nothing is found', async () => {
    const { events } = openExpenses(RULES)
    await events.type(
      await screen.findByLabelText('Find a shop or a person'),
      'oak',
    )
    expect(await findTitle('Nothing was found')).toBeInTheDocument()
    expect(screen.getByLabelText('Find a shop or a person')).toHaveFocus()
    await events.click(button('Clear the search'))
    expect(await findButton(/Birch/)).toBeInTheDocument()
  })
})
