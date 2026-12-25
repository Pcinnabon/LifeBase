import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import {
  CAFES,
  fakeExpenses,
  fakeReceipt,
  fakeTransaction,
  GROCERIES,
  sampleExpenses,
} from '@/test/fakeExpenses'
import { combine } from '@/test/fakePrograms'
import { renderRoute } from '@/test/render'
import { moneyText, monthText } from './money'
import { expensesTexts } from './texts'

afterEach(async () => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await i18n.changeLanguage('en')
})

const member = demoUser({
  enabled_sections: ['expenses'],
  completed_section_setups: ['expenses'],
})

function open(
  path = '/expenses',
  data = sampleExpenses(),
  { user = member, before }: { user?: typeof member; before?: FakeRoutes } = {},
) {
  const routes = fakeExpenses(data)
  const calls = fakeApi(user, before ? combine(before, routes) : routes)
  const events = userEvent.setup({ applyAccept: false })
  const { router } = renderRoute(path)
  return { calls, events, router, data }
}

const changesOf = (calls: ReturnType<typeof fakeApi>) =>
  calls.filter(({ method }) => method !== 'GET')
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const findButton = (name: string | RegExp) =>
  screen.findByRole('button', { name })
const link = (name: string | RegExp) => screen.findByRole('link', { name })
const filePicker = (label: string) => screen.getByLabelText(label)

describe('the overview', () => {
  it('shows the month, its limits and what needs an answer', async () => {
    open()
    // Transfers and an unanswered person do not count.
    expect(
      await screen.findByRole('heading', { name: '₸7,000' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('₸1,000 more than by this day last month.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Income ₸90,000')).toBeInTheDocument()
    expect(
      screen.getByText('3 questions about new transactions'),
    ).toBeInTheDocument()

    // The wine of the receipt is not groceries.
    expect(
      await link(/Groceries.*₸2,000.*₸2,000 left of ₸4,000/),
    ).toHaveAttribute(
      'href',
      `/expenses/transactions?month=2026-12&category=${GROCERIES.id}`,
    )
    expect(await link(/Alcohol.*₸3,000.*43% of spending/)).toBeInTheDocument()
    expect(await link(/Cafes.*₸500 over the limit/)).toBeInTheDocument()
    expect(await link(/Without a category.*₸500/)).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: 'Spending by day, December 2026' }),
    ).toBeInTheDocument()
  })

  it('goes through the months', async () => {
    const { events } = open()
    await screen.findByRole('heading', { name: '₸7,000' })
    expect(button('Next month')).toBeDisabled()
    await events.click(button('Previous month'))
    expect(
      await screen.findByRole('heading', { name: '₸6,000' }),
    ).toBeInTheDocument()
    await events.click(button('Next month'))
    expect(
      await screen.findByRole('heading', { name: '₸7,000' }),
    ).toBeInTheDocument()
  })

  it('compares a finished month as a whole, in Russian too', async () => {
    await i18n.changeLanguage('ru')
    const data = sampleExpenses()
    data.transactions.push(
      fakeTransaction(8, { date: '2026-10-30', amount_minor: -700000 }),
    )
    open('/expenses?month=2026-11', data, {
      user: { ...member, locale: 'ru' },
    })
    const less = expensesTexts.ru.overview.less.replace(
      '{{sum}}',
      moneyText(100000, 'KZT', 'ru', { whole: true }),
    )
    // Testing Library reads a no-break space as a space.
    expect(
      await screen.findByText(less.replace(/\s/g, ' ')),
    ).toBeInTheDocument()
    expect(screen.getByText(monthText('2026-11', 'ru'))).toBeInTheDocument()
  })

  it('lists the payments of every month and other currencies', async () => {
    const data = sampleExpenses()
    for (const month of ['10', '11', '12']) {
      data.transactions.push(
        fakeTransaction(20 + Number(month), {
          name: 'Music',
          key: 'shop:music',
          date: `2026-${month}-12`,
          amount_minor: -34950,
          category_id: CAFES.id,
        }),
      )
    }
    open('/expenses', data, {
      before: ({ path }) => {
        if (!path.startsWith('/api/v1/expenses/overview')) return undefined
        // One payment in dollars beside what the fake API counts.
        const answer = fakeExpenses(data)({ method: 'GET', path, body: null })
        if (!answer) return undefined
        return new Response(
          new ReadableStream({
            async start(controller) {
              const overview: object = await answer.json()
              controller.enqueue(
                new TextEncoder().encode(
                  JSON.stringify({
                    ...overview,
                    other_currencies: [{ currency: 'USD', spent_minor: 1999 }],
                  }),
                ),
              )
              controller.close()
            },
          }),
          { status: 200 },
        )
      },
    })
    expect(
      await screen.findByRole('heading', { name: 'Every month · ₸349.50' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Next on January 12, 2027')).toBeInTheDocument()
    expect(screen.getByText('And $19.99 more')).toBeInTheDocument()
  })

  it('starts with a statement when there is nothing yet', async () => {
    open('/expenses', { ...sampleExpenses(), transactions: [] })
    expect(
      await screen.findByRole('heading', { name: 'Where does the money go?' }),
    ).toBeInTheDocument()
    expect(await link('Upload a statement')).toHaveAttribute(
      'href',
      '/expenses/upload',
    )
  })

  it('says when it did not load', async () => {
    open('/expenses', sampleExpenses(), {
      before: ({ path }) =>
        path.startsWith('/api/v1/expenses/overview')
          ? json(500, { error: { code: 'internal_error' } })
          : undefined,
    })
    expect(await findButton('Try again')).toBeInTheDocument()
  })
})

describe('transactions', () => {
  it('lists them by day and corrects one with its receipt', async () => {
    const { calls, events } = open('/expenses/transactions')
    expect(
      await screen.findByRole('heading', { name: 'Thursday, December 24' }),
    ).toBeInTheDocument()
    await events.click(await findButton(/Birch.*Groceries · 3 products/))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('BIRCH 14 KZ')).toBeInTheDocument()
    expect(within(sheet).getByText('Receipt: Birch LLP')).toBeInTheDocument()
    expect(within(sheet).getByText('2 × ₸600')).toBeInTheDocument()
    expect(within(sheet).getByText('Product without a name')).toBeVisible()
    expect(button('Save')).toBeDisabled()

    await events.click(within(sheet).getByRole('button', { name: /Cafes/ }))
    await events.type(within(sheet).getByLabelText('Note'), 'party')
    await events.click(within(sheet).getByRole('switch'))
    await events.click(button('Save'))
    expect(await findButton(/Birch.*Cafes/)).toBeInTheDocument()
    expect(changesOf(calls)).toMatchObject([
      {
        method: 'PATCH',
        body: {
          name: 'Birch',
          kind: 'expense',
          category_id: CAFES.id,
          note: 'party',
          remember: true,
        },
      },
    ])
  })

  it('filters by kind and category, and searches every month', async () => {
    const { calls, events, router } = open('/expenses/transactions')
    await findButton(/Salary.*Income.*\+₸90,000/)
    await events.click(button('Income'))
    await waitFor(() =>
      expect(screen.queryByText('Corner cafe')).not.toBeInTheDocument(),
    )
    await events.click(button('All'))
    await events.selectOptions(
      screen.getByLabelText('Category'),
      'Without a category',
    )
    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: /KIOSK.*Needs an answer/ }),
      ).toHaveLength(2),
    )
    expect(router.state.location.search).toBe('?category=none')
    await events.selectOptions(
      screen.getByLabelText('Category'),
      'All categories',
    )
    await events.type(
      screen.getByLabelText('Find a transaction or a product'),
      'red wine',
    )
    expect(await screen.findByText('Searching all months')).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByText('Birch')).toHaveLength(1))
    expect(calls.some(({ path }) => path.includes('q=red+wine'))).toBe(true)
    await events.type(
      screen.getByLabelText('Find a transaction or a product'),
      'xyz',
    )
    expect(await screen.findByText('Nothing found.')).toBeInTheDocument()
  })

  it('shows more when there are many', async () => {
    const data = sampleExpenses()
    data.transactions = Array.from({ length: 60 }, (_, index) =>
      fakeTransaction(1000 + index, { name: `Shop number ${index}` }),
    )
    const { events } = open('/expenses/transactions', data)
    await events.click(await findButton('Show more'))
    expect(await screen.findByText('Shop number 59')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Show more' }),
    ).not.toBeInTheDocument()
  })

  it('changes and deletes what was written by hand', async () => {
    const data = sampleExpenses()
    data.transactions = [
      fakeTransaction(40, {
        name: 'Bazaar',
        source: 'manual',
        cash: true,
        account_name: null,
        account_digits: null,
      }),
    ]
    const { calls, events } = open('/expenses/transactions', data)
    await events.click(await findButton(/Bazaar/))
    const sum = await screen.findByLabelText('Sum')
    await events.clear(sum)
    await events.type(sum, 'abc')
    await events.click(button('Save'))
    expect(screen.getByText(/Enter a sum/)).toBeInTheDocument()
    await events.clear(sum)
    await events.type(sum, '1 250,50')
    await events.click(button('Save'))
    await findButton(/Bazaar.*−₸1,250\.50/)
    expect(changesOf(calls)[0].body).toMatchObject({ amount_minor: 125050 })

    await events.click(await findButton(/Bazaar/))
    await events.click(await findButton('Delete'))
    const asked = await screen.findByRole('alertdialog')
    await events.click(within(asked).getByRole('button', { name: 'Delete' }))
    expect(
      await screen.findByText('Nothing in this month.'),
    ).toBeInTheDocument()
  })

  it('removes only the receipt of a purchase from a statement', async () => {
    const { calls, events } = open('/expenses/transactions')
    await events.click(await findButton(/Birch/))
    await events.click(await findButton('Remove the receipt'))
    const asked = await screen.findByRole('alertdialog')
    expect(asked).toHaveTextContent('The purchase of the statement stays')
    await events.click(
      within(asked).getByRole('button', { name: 'Remove the receipt' }),
    )
    await waitFor(() => expect(changesOf(calls)).toHaveLength(1))
    expect(await findButton(/Birch.*Groceries.*−₸5,000/)).not.toHaveTextContent(
      'products',
    )
  })

  it('asks before losing changes', async () => {
    const { events } = open('/expenses/transactions')
    await events.click(await findButton(/Corner cafe/))
    await events.type(await screen.findByLabelText('Name'), '!')
    await events.click(button('Cancel'))
    expect(
      await screen.findByText('The changes are not saved yet.'),
    ).toBeInTheDocument()
  })

  it('says when an operation is gone', async () => {
    const { events, data } = open('/expenses/transactions')
    const row = await findButton(/Corner cafe/)
    data.transactions = data.transactions.filter(
      ({ name }) => name !== 'Corner cafe',
    )
    await events.click(row)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'There is no such record.',
    )
  })
})

describe('questions', () => {
  it('asks one by one and settles everything at once', async () => {
    const { calls, events } = open('/expenses/questions')
    expect(
      await screen.findByRole('heading', { name: 'What is “KIOSK”?' }),
    ).toBeInTheDocument()
    expect(screen.getByText('3 questions left')).toBeInTheDocument()
    expect(screen.getByText('−₸500 · 2 transactions')).toBeInTheDocument()
    expect(button('Save')).toBeDisabled()
    await events.click(await findButton('Cafes and restaurants'))
    const name = screen.getByLabelText('What to call it')
    await events.clear(name)
    await events.type(name, 'Kiosk')
    await events.click(button('Save'))

    expect(
      await screen.findByRole('heading', {
        name: 'What was the transfer to “Anna K” for?',
      }),
    ).toBeInTheDocument()
    expect(changesOf(calls)[0].body).toEqual({
      key: 'shop:kiosk',
      kind: 'expense',
      category_id: CAFES.id,
      name: 'Kiosk',
      remember: true,
    })
    await events.click(button('Transfer'))
    expect(screen.getByText(/Counts neither as spending/)).toBeInTheDocument()
    await events.click(screen.getByRole('switch'))
    await events.click(button('Save'))

    // A product whose receipt has only a code.
    expect(
      await screen.findByRole('heading', { name: 'What was this product?' }),
    ).toBeInTheDocument()
    expect(changesOf(calls)[1].body).toMatchObject({
      kind: 'transfer',
      category_id: null,
      remember: false,
    })
    await events.type(screen.getByLabelText('Name of the product'), 'Nectar')
    await events.click(button('Save'))
    expect(
      await screen.findByRole('heading', { name: 'No questions' }),
    ).toBeInTheDocument()
  })

  it('lets the member skip and come back', async () => {
    const { events } = open('/expenses/questions')
    await screen.findByText('3 questions left')
    for (const _ of [1, 2, 3]) await events.click(await findButton('Skip'))
    expect(
      await screen.findByRole('heading', { name: 'The rest can wait' }),
    ).toBeInTheDocument()
    await events.click(button('Back to the questions'))
    expect(
      await screen.findByRole('heading', { name: 'What is “KIOSK”?' }),
    ).toBeInTheDocument()
  })
})

const PDF = new File(['%PDF'], 'statement.pdf', { type: 'application/pdf' })

describe('statements', () => {
  it('uploads one and says what came of it', async () => {
    const data = sampleExpenses()
    data.upload = {
      to_review: 2,
      statements: [
        {
          ...data.statements[0],
          id: '00000000-0000-4000-8000-000000000699',
          added: 24,
          repeated: 3,
        },
      ],
    }
    const { events } = open('/expenses/upload', data)
    await findButton('Choose a file')
    await events.upload(filePicker('Choose a file'), PDF)
    expect(
      await screen.findByText('24 transactions added. 3 were here already'),
    ).toBeInTheDocument()
    expect(
      screen.getByText("The sums match the bank's totals."),
    ).toBeInTheDocument()
    expect(await link('Answer')).toHaveAttribute('href', '/expenses/questions')
  })

  it('warns when something was not read', async () => {
    const data = sampleExpenses()
    const [one] = data.statements
    data.upload = {
      to_review: 0,
      statements: [
        { ...one, id: 'a', unread: 2 },
        { ...one, id: 'b', totals_match: false },
        { ...one, id: 'c', totals_match: null },
      ],
    }
    const { events } = open('/expenses/upload', data)
    await findButton('Choose a file')
    await events.upload(filePicker('Choose a file'), PDF)
    expect(
      await screen.findByText(/2 rows could not be read/),
    ).toBeInTheDocument()
    expect(screen.getByText(/do not match the bank/)).toBeInTheDocument()
  })

  it('says why a file is not taken', async () => {
    const { events } = open('/expenses/upload')
    await findButton('Choose a file')
    await events.upload(filePicker('Choose a file'), PDF)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This does not look like a statement',
    )
  })

  it('takes an upload back', async () => {
    const { calls, events } = open('/expenses/upload')
    await events.click(await findButton(/Card · 1234/))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      '7 transactions of this statement will be deleted.',
    )
    await events.click(button('Undo the upload'))
    await waitFor(() =>
      expect(screen.queryByText('Uploaded statements')).not.toBeInTheDocument(),
    )
    expect(changesOf(calls)).toMatchObject([{ method: 'DELETE' }])
  })
})

vi.mock('./scanQr', () => ({
  scanQr: vi.fn<(file: File) => Promise<string | null>>(async (file) =>
    file.name === 'qr.jpg' ? 'https://cabinet.wofd.kz/consumer?i=1' : null,
  ),
}))

describe('receipts and cash', () => {
  it('reads the code in a photo and shows the products', async () => {
    const data = sampleExpenses()
    data.receipt = fakeReceipt(2, data.transactions[1].id)
    const { calls, events } = open('/expenses/add', data)
    await findButton('Photo of the QR code')
    const picker = filePicker('Photo of the QR code')
    await events.upload(picker, new File(['x'], 'cat.jpg'))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No QR code found',
    )
    await events.upload(picker, new File(['x'], 'qr.jpg'))
    expect(
      await screen.findByText('Receipt added: Birch LLP'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('It joined a purchase of your statement.'),
    ).toBeInTheDocument()
    expect(changesOf(calls)[0].body).toEqual({
      url: 'https://cabinet.wofd.kz/consumer?i=1',
    })
  })

  it('takes a link too and says when it is not a receipt', async () => {
    const { events } = open('/expenses/add')
    await events.type(
      await screen.findByLabelText('Link from the QR code'),
      'https://example.test/',
    )
    await events.click(button('Add by the link'))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This is not a link to a receipt',
    )
  })

  it('writes an expense and an income down', async () => {
    const { calls, events, router } = open('/expenses/add')
    await events.click(await findButton('Save'))
    expect(screen.getByText(/Enter a sum/)).toBeInTheDocument()
    expect(screen.getByText('Say what for or where.')).toBeInTheDocument()
    await events.type(screen.getByLabelText('Sum'), '1250')
    await events.type(screen.getByLabelText('Where'), 'Bazaar')
    await events.click(button('Groceries'))
    await events.click(button('Save'))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/expenses'),
    )
    expect(changesOf(calls)[0].body).toEqual({
      kind: 'expense',
      name: 'Bazaar',
      item: '',
      amount_minor: 125000,
      currency: 'KZT',
      date: '2026-12-24',
      category_id: GROCERIES.id,
      note: null,
    })
  })
})

describe('products', () => {
  it('shows what a product costs, renames it and merges it', async () => {
    const { calls, events } = open('/expenses/products')
    await events.click(await link(/Milk 1 l.*1 purchase.*₸1,200/))
    expect(
      await screen.findByRole('heading', { name: '₸1,200', level: 2 }),
    ).toBeInTheDocument()
    expect(screen.getByText('1 purchase · 2 in total')).toBeInTheDocument()
    expect(screen.getByText(/Birch LLP · 2 × ₸600/)).toBeInTheDocument()

    const name = screen.getByLabelText('Name of the product')
    await events.clear(name)
    await events.type(name, 'Milk')
    await events.click(button('Alcohol'))
    await events.click(button('Same as the purchase'))
    await events.click(button('Save'))
    expect(
      await screen.findByRole('heading', { name: 'Milk' }),
    ).toBeInTheDocument()

    await events.click(button('Merge'))
    const sheet = await screen.findByRole('dialog')
    await events.type(within(sheet).getByLabelText('Find a product'), 'wine')
    await events.click(
      await within(sheet).findByRole('button', { name: /Red wine/ }),
    )
    await events.click(within(sheet).getByRole('button', { name: 'Merge' }))
    expect(
      await screen.findByRole('heading', { name: '₸4,200', level: 2 }),
    ).toBeInTheDocument()
    expect(changesOf(calls)).toHaveLength(2)
    // Two prices now: the lowest and the highest.
    expect(screen.getByText('₸600 / ₸3,000')).toBeInTheDocument()
  })

  it('searches, and offers a receipt when there is nothing', async () => {
    const { events, router } = open('/expenses/products', {
      ...sampleExpenses(),
      products: [],
    })
    expect(await link('Add a receipt')).toBeInTheDocument()
    await events.click(button('For all time'))
    expect(router.state.location.search).toBe('?period=all')
    await events.type(screen.getByLabelText('Find a product'), 'tea')
    expect(await screen.findByText('Nothing found.')).toBeInTheDocument()
  })

  it('says when a product is gone', async () => {
    open('/expenses/products/none')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'There is no such record.',
    )
  })
})

describe('shops', () => {
  it('shows how much is spent at each and what was bought there', async () => {
    const { events, router } = open('/expenses/sellers')
    const birch = await link(/Birch.*1 purchase.*₸5,000/)
    expect(await link(/KIOSK.*2 purchases · ₸250 on average/)).toBeVisible()
    // Money sent to a person is not a shop.
    expect(screen.queryByText('Anna K')).not.toBeInTheDocument()
    await events.click(birch)

    expect(
      await screen.findByRole('heading', { name: '₸11,000', level: 2 }),
    ).toBeInTheDocument()
    expect(screen.getByText('2 purchases · Groceries')).toBeInTheDocument()
    expect(screen.getByText('₸5,500')).toBeInTheDocument()
    expect(screen.getByText('1 Example Street')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'By month' })).toBeInTheDocument()
    expect(await link(/Red wine.*₸3,000/)).toHaveAttribute(
      'href',
      expect.stringContaining('/expenses/products/'),
    )
    await events.click(await findButton(/Birch.*November 10/))
    // The sheet does not lead to the page it is on.
    await screen.findByRole('dialog')
    expect(
      screen.queryByRole('button', { name: 'All purchases at this shop' }),
    ).not.toBeInTheDocument()
    expect(router.state.location.pathname).toContain('/expenses/sellers/')
  })

  it('opens from a transaction', async () => {
    const { events, router } = open('/expenses/transactions')
    await events.click(await findButton(/Corner cafe/))
    await events.click(await findButton('All purchases at this shop'))
    expect(
      await screen.findByRole('heading', { name: 'Corner cafe' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Products come from receipts only/)).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(router.state.location.pathname).toContain('/expenses/sellers/')
  })

  it('searches, shows more and says when there is nothing', async () => {
    const data = sampleExpenses()
    data.transactions = Array.from({ length: 60 }, (_, index) =>
      fakeTransaction(2000 + index, {
        name: index < 45 ? 'Bazaar' : `Shop ${index}`,
      }),
    )
    const { events } = open('/expenses/sellers', data)
    await events.type(await screen.findByLabelText('Find a shop'), 'baz')
    await events.click(await link(/Bazaar/))
    await events.click(await findButton('Show more'))
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Bazaar/ })).toHaveLength(
        40,
      ),
    )
  })

  it('offers a statement when there is nothing', async () => {
    const { events } = open('/expenses/sellers', {
      ...sampleExpenses(),
      transactions: [],
    })
    expect(await link('Upload a statement')).toBeInTheDocument()
    await events.type(screen.getByLabelText('Find a shop'), 'x')
    expect(await screen.findByText('Nothing found.')).toBeInTheDocument()
    // Clearing keeps the keyboard of a phone open.
    await events.click(button('Clear'))
    expect(screen.getByLabelText('Find a shop')).toHaveFocus()
    expect(await link('Upload a statement')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Clear' }),
    ).not.toBeInTheDocument()
  })

  it('says when a shop is gone', async () => {
    open('/expenses/sellers/none')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'There is no such record.',
    )
  })
})

describe('settings', () => {
  it('lead to the categories: a limit, a new one, a deleted one', async () => {
    const { calls, events } = open('/expenses/settings')
    await events.click(await link(/Categories and limits/))
    await events.click(await findButton(/Alcohol/))
    await events.type(await screen.findByLabelText('Limit for a month'), 'x')
    await events.click(button('Save'))
    expect(screen.getByText(/Enter a sum/)).toBeInTheDocument()
    await events.clear(screen.getByLabelText('Limit for a month'))
    await events.type(screen.getByLabelText('Limit for a month'), '15000')
    await events.click(button('Save'))
    expect(await findButton(/Alcohol.*up to ₸15,000/)).toBeInTheDocument()

    await events.click(await findButton('New category'))
    await events.type(await screen.findByLabelText('Name'), 'Hobby')
    await events.click(button('Tool'))
    await events.click(button('Save'))
    await events.click(await findButton('Hobby'))
    await events.click(await findButton('Delete'))
    const asked = await screen.findByRole('alertdialog')
    await events.click(within(asked).getByRole('button', { name: 'Delete' }))
    await waitFor(() =>
      expect(screen.queryByText('Hobby')).not.toBeInTheDocument(),
    )
    expect(changesOf(calls).map(({ method, body }) => [method, body])).toEqual([
      ['PATCH', { icon: 'wine', limit_minor: 1500000 }],
      ['POST', { name: 'Hobby', icon: 'tools', limit_minor: null }],
      ['DELETE', null],
    ])
  })

  it('lead to what is remembered, and it can be forgotten', async () => {
    const { events } = open('/expenses/settings')
    await events.click(await link(/What is remembered/))
    await events.type(await screen.findByLabelText('Find'), 'bir')
    await events.click(await findButton(/Birch.*Groceries/))
    await events.click(await findButton('Forget'))
    expect(await screen.findByText(/^No|^Nothing/)).toBeInTheDocument()
  })
})
