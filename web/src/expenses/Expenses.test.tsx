import { fireEvent, screen, waitFor, within } from '@testing-library/react'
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
      screen.getByText('₸1,000 more than by November 24. Income ₸90,000.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('2 questions about new transactions'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Transfers count as spending only if you say so.'),
    ).toBeInTheDocument()

    // The wine of the receipt is not groceries.
    expect(
      await link(/Groceries.*₸2,000 left of ₸4,000.*₸2,000/),
    ).toHaveAttribute(
      'href',
      `/expenses/transactions?month=2026-12&category=${GROCERIES.id}`,
    )
    expect(await link(/Alcohol.*43% of spending.*₸3,000/)).toBeInTheDocument()
    expect(await link(/Cafes.*₸500 over the limit/)).toBeInTheDocument()
    expect(
      await link(/Without a category.*Waits for your answer.*₸500/),
    ).toBeInTheDocument()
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
        return Promise.resolve(
          fakeExpenses(data)({ method: 'GET', path, body: null }),
        )
          .then((answer) => answer?.json())
          .then((overview: object) =>
            json(200, {
              ...overview,
              other_currencies: [{ currency: 'USD', spent_minor: 1999 }],
            }),
          )
      },
    })
    expect(
      await screen.findByRole('heading', { name: 'Every month · ₸349.50' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Next on January 12')).toBeInTheDocument()
    expect(screen.getByText('And $19.99 more.')).toBeInTheDocument()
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

  it('offers the last month while this one is empty', async () => {
    const data = sampleExpenses()
    data.transactions = data.transactions.filter(
      ({ date, review }) => date < '2026-12-01' || review,
    )
    for (const one of data.transactions) one.date = '2026-11-10'
    data.statements[0].period_last = '2026-11-30'
    const { events } = open('/expenses', data)
    expect(
      await screen.findByRole('heading', { name: 'Nothing in December yet' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/^The last statement is for November\. December’s/),
    ).toBeInTheDocument()
    // The questions wait in any month.
    expect(await link('Answer')).toBeInTheDocument()
    await events.click(button('See November'))
    expect(
      await screen.findByRole('heading', { name: '₸6,500' }),
    ).toBeInTheDocument()
    await events.click(button('Previous month'))
    expect(
      await screen.findByRole('heading', { name: 'Nothing in October' }),
    ).toBeInTheDocument()
    expect(await link('Upload a statement')).toBeInTheDocument()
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
    await events.click(await findButton(/Birch.*Groceries · 3 items/))
    const sheet = await screen.findByRole('dialog')
    expect(
      within(sheet).getByText('Today, 18:05 · Card · •• 1234'),
    ).toBeInTheDocument()
    expect(within(sheet).getByText('Milk 1 l · 2 × ₸600')).toBeInTheDocument()
    expect(within(sheet).getByText('Product without a name')).toBeVisible()
    expect(button('Save')).toBeDisabled()

    await events.click(within(sheet).getByRole('button', { name: /Cafes/ }))
    await events.click(button('Save'))
    expect(await findButton(/Birch.*Cafes/)).toBeInTheDocument()
    expect(changesOf(calls)).toMatchObject([
      {
        method: 'PATCH',
        body: { name: 'Birch', kind: 'expense', category_id: CAFES.id },
      },
    ])
  })

  it('shows a long receipt in part', async () => {
    const data = sampleExpenses()
    const [birch] = data.transactions
    if (birch.receipt) {
      birch.receipt.items = Array.from({ length: 9 }, (_, index) => ({
        ...fakeReceipt(1, '').items[0],
        product_id: data.products[0].id,
        quantity: index + 2,
      }))
    }
    const { events } = open('/expenses/transactions', data)
    await events.click(await findButton(/Birch.*9 items/))
    const sheet = within(await screen.findByRole('dialog'))
    expect(sheet.getAllByText(/^Milk 1 l/)).toHaveLength(3)
    await events.click(sheet.getByRole('button', { name: 'Show all 9' }))
    expect(sheet.getAllByText(/^Milk 1 l/)).toHaveLength(9)
  })

  it('asks about the past when one answer changes for good', async () => {
    const data = sampleExpenses()
    data.transactions.push(
      fakeTransaction(8, {
        name: 'Corner cafe',
        key: 'shop:corner cafe',
        date: '2026-12-02',
        category_id: CAFES.id,
      }),
    )
    const { calls, events } = open('/expenses/transactions', data)
    await events.click((await screen.findAllByText('Corner cafe'))[0])
    const sheet = within(await screen.findByRole('dialog'))
    await events.click(sheet.getByRole('button', { name: 'Groceries' }))
    await events.type(sheet.getByLabelText('Note'), 'party')
    await events.click(sheet.getByRole('switch'))
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    const asked = within(await screen.findByRole('alertdialog'))
    expect(
      asked.getByText(/^1 purchase at Corner cafe is in Cafes/),
    ).toBeInTheDocument()
    await events.click(asked.getByRole('button', { name: 'Change 1 purchase' }))
    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: /Corner cafe.*Groceries/ }),
      ).toHaveLength(2),
    )
    expect(changesOf(calls)[0].body).toMatchObject({
      note: 'party',
      remember: true,
      past: true,
    })
  })

  it('take the category off a purchase, and leave an open question open', async () => {
    const { calls, events } = open('/expenses/transactions')
    await events.click(await findButton(/^Corner cafe/))
    let sheet = within(await screen.findByRole('dialog'))
    await events.click(
      sheet.getByRole('button', { name: 'Without a category' }),
    )
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(changesOf(calls)[0].body).toMatchObject({ category_id: null })

    await events.click(
      (await screen.findAllByRole('button', { name: /^KIOSK/ }))[0],
    )
    sheet = within(await screen.findByRole('dialog'))
    expect(
      sheet.queryByRole('button', { name: 'Without a category' }),
    ).not.toBeInTheDocument()
    await events.type(sheet.getByLabelText('Note'), 'party')
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(changesOf(calls)).toHaveLength(2))
    expect(changesOf(calls)[1].body).not.toHaveProperty('category_id')
  })

  it('counts a transfer only when the member says so', async () => {
    const { calls, events } = open('/expenses/transactions')
    await events.click(await findButton(/Anna K.*Transfer · Needs an answer/))
    const sheet = within(await screen.findByRole('dialog'))
    expect(sheet.getByText('Count it as spending?')).toBeInTheDocument()
    await events.type(sheet.getByLabelText('Note'), 'debt')
    expect(sheet.getByRole('button', { name: 'Save' })).toBeDisabled()
    await events.click(
      sheet.getByRole('button', { name: /^No, do not count it/ }),
    )
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    expect(await findButton(/Anna K.*Not counted/)).toBeInTheDocument()
    expect(changesOf(calls)[0].body).toMatchObject({
      kind: 'transfer',
      category_id: null,
      note: 'debt',
      remember: true,
      past: false,
    })
  })

  it('keeps the question of a shop open when only a note is written', async () => {
    const { calls, events } = open('/expenses/transactions')
    await events.click(
      (
        await screen.findAllByRole('button', { name: /KIOSK.*Needs an answer/ })
      )[0],
    )
    const sheet = within(await screen.findByRole('dialog'))
    expect(sheet.getByRole('button', { name: 'Save' })).toBeDisabled()
    await events.type(sheet.getByLabelText('Note'), 'keys')
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(changesOf(calls)).toHaveLength(1))
    expect(changesOf(calls)[0].body).toEqual({ name: 'KIOSK', note: 'keys' })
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
    expect(
      await screen.findByText('All months are searched'),
    ).toBeInTheDocument()
    expect(
      await findButton(/Birch.*On the receipt: Red wine/),
    ).toBeInTheDocument()
    expect(calls.some(({ path }) => path.includes('q=red+wine'))).toBe(true)
    await events.type(
      screen.getByLabelText('Find a transaction or a product'),
      'xyz',
    )
    expect(
      await screen.findByRole('heading', { name: 'Nothing was found' }),
    ).toBeInTheDocument()
    // Only the search stays, and the cursor in it.
    expect(
      screen.getByLabelText('Find a transaction or a product'),
    ).toHaveFocus()
    expect(screen.queryByLabelText('Category')).not.toBeInTheDocument()
    await events.click(button('Reset'))
    expect(await findButton(/Birch.*Groceries/)).toBeInTheDocument()
  })

  it('says when a month has none of this kind, or none at all', async () => {
    const { events, router } = open(
      '/expenses/transactions?month=2026-11&kind=income',
    )
    expect(
      await screen.findByText(/^There are no such transactions in this month/),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Category')).toBeInTheDocument()
    await events.click(button('Reset'))
    expect(await findButton(/Birch/)).toBeInTheDocument()
    expect(router.state.location.search).toBe('?month=2026-11')
    await events.click(button('Previous month'))
    expect(
      await screen.findByRole('heading', { name: 'Nothing in October' }),
    ).toBeInTheDocument()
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
    await events.click(await findButton(/Bazaar.*cash/))
    expect(await screen.findByText('Written by hand, cash')).toBeVisible()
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
    expect(asked).toHaveTextContent('Bazaar, ₸1,250.50, December 24.')
    await events.click(within(asked).getByRole('button', { name: 'Delete' }))
    expect(
      await screen.findByRole('heading', { name: 'Nothing in December yet' }),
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
      'items',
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

vi.mock('./scanQr', () => ({
  scanQr: vi.fn<(file: File) => Promise<string | null>>(async (file) =>
    file.name === 'qr.jpg' ? 'https://cabinet.wofd.kz/consumer?i=1' : null,
  ),
  scanFrame: vi.fn<() => string | null>(() => frames.shift() ?? null),
}))

/** What the camera sees, look by look. */
const frames: (string | null)[] = []

/** A camera of the browser, which jsdom does not have. */
function fakeCamera(answer: () => Promise<MediaStream>) {
  const getUserMedia = vi.fn<() => Promise<MediaStream>>(answer)
  vi.stubGlobal(
    'navigator',
    Object.create(navigator, {
      mediaDevices: { value: { getUserMedia } },
    }),
  )
  return vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
}

/** The answer to a receipt that is not taken. */
const refuse =
  (status: number, code: string): FakeRoutes =>
  ({ method, path }) =>
    method === 'POST' && path === '/api/v1/expenses/receipts'
      ? json(status, { error: { code } })
      : undefined

/** From the window: the page under it does not take a pointer. */
const choosePhoto = (name: string) =>
  fireEvent.change(filePicker('Photo of the QR code'), {
    target: { files: [new File(['x'], name)] },
  })

describe('receipts and cash', () => {
  it('offers four ways and shows nothing else', async () => {
    fakeCamera(() => Promise.reject(new Error('not asked')))
    const { events, router } = open('/expenses/add')
    for (const name of [
      /^Scan the QR code/,
      /^Photo of the QR code/,
      /^By a link/,
    ]) {
      expect(await screen.findByRole('button', { name })).toBeEnabled()
    }
    expect(await link(/^With an assistant/)).toHaveAttribute(
      'href',
      '/expenses/assistant',
    )
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

    // What is typed by hand survives a look at the receipts.
    const tabs = within(screen.getByRole('navigation', { name: 'What to add' }))
    const tab = (name: string) => tabs.getByRole('button', { name })
    await events.click(tab('Expense'))
    expect(tab('Expense')).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('button', { name: /^By a link/ })).toBeNull()
    await events.type(screen.getByLabelText('Sum'), '700')
    await events.click(tab('Receipt'))
    expect(router.state.location.search).toBe('')
    await events.click(tab('Expense'))
    expect(screen.getByLabelText('Sum')).toHaveValue('700')
  })

  it('reads the code in a photo and says so in a message', async () => {
    const data = sampleExpenses()
    data.receipt = fakeReceipt(2, data.transactions[1].id)
    const { calls, events } = open('/expenses/add', data)
    await findButton(/^Photo of the QR code/)
    choosePhoto('cat.jpg')
    const sheet = within(
      await screen.findByRole('dialog', { name: 'No QR code found' }),
    )
    expect(sheet.getByRole('alert')).toHaveTextContent('without glare')
    // Without a camera there is nothing to scan with.
    expect(sheet.queryByRole('button', { name: /^Scan/ })).toBeNull()
    expect(
      sheet.getByRole('button', { name: 'Choose another photo' }),
    ).toBeEnabled()
    choosePhoto('qr.jpg')
    expect(
      await screen.findByText('Receipt added: Birch LLP, ₸5,000'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(changesOf(calls)[0].body).toEqual({
      url: 'https://cabinet.wofd.kz/consumer?i=1',
    })
    await events.click(button('See it'))
    const purchase = within(await screen.findByRole('dialog'))
    expect(purchase.getByDisplayValue('Corner cafe')).toBeInTheDocument()
    await events.click(purchase.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await findButton(/^Photo of the QR code/)).toBeInTheDocument()
  })

  it('scans the code with the camera and turns it off', async () => {
    const stop = vi.fn<() => void>()
    const track = Object.assign(new EventTarget(), { stop })
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: only the tracks are used
    const stream = { getTracks: () => [track] } as unknown as MediaStream
    const play = fakeCamera(async () => stream)
    const data = sampleExpenses()
    data.receipt = fakeReceipt(2, data.transactions[1].id)
    const { calls, events } = open('/expenses/add', data)
    await events.click(await findButton(/^Scan the QR code/))
    expect(await screen.findByLabelText('What the camera sees')).toBeVisible()
    await events.click(button('Cancel'))
    await waitFor(() => expect(stop).toHaveBeenCalledOnce())
    expect(changesOf(calls)).toHaveLength(0)

    // Another app has taken the camera away.
    await events.click(button(/^Scan the QR code/))
    await screen.findByLabelText('What the camera sees')
    await waitFor(() => expect(play).toHaveBeenCalledTimes(2))
    track.dispatchEvent(new Event('ended'))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The camera does not work.',
    )
    await events.click(button('Cancel'))

    frames.push(null, 'https://cabinet.wofd.kz/consumer?i=2')
    await events.click(button(/^Scan the QR code/))
    expect(await screen.findByText(/^Receipt added: /)).toBeInTheDocument()
    expect(stop).toHaveBeenCalledTimes(3)
    expect(changesOf(calls).map(({ body }) => body)).toEqual([
      { url: 'https://cabinet.wofd.kz/consumer?i=2' },
    ])
  })

  it('offers a photo when the camera is not allowed', async () => {
    fakeCamera(() => Promise.reject(new DOMException('no', 'NotAllowedError')))
    const { events } = open('/expenses/add')
    await events.click(await findButton(/^Scan the QR code/))
    const sheet = within(await screen.findByRole('dialog'))
    expect(await sheet.findByRole('alert')).toHaveTextContent(
      'The browser keeps the camera from the website.',
    )
    const choose = vi.spyOn(HTMLInputElement.prototype, 'click')
    await events.click(
      sheet.getByRole('button', { name: 'Photo of the QR code' }),
    )
    expect(choose).toHaveBeenCalledOnce()
    choosePhoto('cat.jpg')
    expect(
      await screen.findByRole('dialog', { name: 'No QR code found' }),
    ).toBeInTheDocument()
    expect(button('Scan the QR code')).toBeEnabled()
  })

  it('takes a link, and sends a receipt it cannot read to an assistant', async () => {
    const { events, router, data } = open('/expenses/add')
    await events.click(await findButton(/^By a link/))
    expect(button('Add by the link')).toBeDisabled()
    await events.type(
      screen.getByLabelText('Link to the receipt'),
      'https://example.test/',
    )
    await events.click(button('Add by the link'))
    const sheet = within(
      await screen.findByRole('dialog', {
        name: 'I can’t read this receipt yet',
      }),
    )
    expect(
      sheet.getByRole('link', { name: 'Add with an assistant' }),
    ).toHaveAttribute('href', '/expenses/assistant')
    // What was typed is still there to correct.
    await events.click(sheet.getByRole('button', { name: 'Correct the link' }))
    expect(screen.getByLabelText('Link to the receipt')).toHaveValue(
      'https://example.test/',
    )
    data.receipt = fakeReceipt(2, 'unknown')
    await events.click(button('Add by the link'))
    expect(await screen.findByText(/^Receipt added: /)).toBeInTheDocument()
    // The message outlives the page: then it leads to the month of the purchase.
    await router.navigate('/expenses')
    await screen.findByRole('button', { name: 'Previous month' })
    await events.click(button('See it'))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/expenses/transactions'),
    )
    expect(router.state.location.search).toBe('?month=2026-12')
  })

  it.each([
    ['receipt_missing', 404, /The operator has no such receipt/, true],
    ['rate_limited', 429, /Too many attempts/, false],
  ] as const)(
    'keeps the window for %s, to try again',
    async (code, status, text, assistant) => {
      const data = sampleExpenses()
      const { events } = open('/expenses/add', data, {
        before: refuse(status, code),
      })
      await events.click(await findButton(/^By a link/))
      await events.type(
        screen.getByLabelText('Link to the receipt'),
        'https://cabinet.wofd.kz/consumer?i=3{Enter}',
      )
      const sheet = within(
        await screen.findByRole('dialog', { name: 'The receipt is not added' }),
      )
      expect(sheet.getByRole('alert')).toHaveTextContent(text)
      expect(sheet.getByRole('button', { name: 'Try again' })).toBeEnabled()
      expect(sheet.queryAllByRole('link')).toHaveLength(assistant ? 1 : 0)
    },
  )

  it('says in a message that a receipt is here already', async () => {
    const { events } = open('/expenses/add', sampleExpenses(), {
      before: refuse(409, 'receipt_exists'),
    })
    await events.click(await findButton(/^By a link/))
    await events.type(
      screen.getByLabelText('Link to the receipt'),
      'https://cabinet.wofd.kz/consumer?i=3{Enter}',
    )
    expect(
      await screen.findByText('This receipt is already added.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('writes an expense and an income down', async () => {
    const { calls, events, router } = open('/expenses/add?manual=')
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
    expect(
      await screen.findByText('Written down: Bazaar, ₸1,250'),
    ).toBeInTheDocument()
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
    expect(screen.getByText('1 purchase · 2 in all')).toBeInTheDocument()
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

    await events.click(button('Merge with another'))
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
    expect(screen.getByText('₸600 / 3,000')).toBeInTheDocument()
  })

  it('searches, and offers a receipt when there is nothing', async () => {
    const { events, router } = open('/expenses/products', {
      ...sampleExpenses(),
      products: [],
    })
    await events.type(await screen.findByLabelText('Find a product'), 'tea')
    expect(
      await screen.findByText('There is no such product in this month.'),
    ).toBeInTheDocument()
    await events.click(button('Search all time'))
    expect(router.state.location.search).toBe('?period=all')
    expect(
      await screen.findByText('No receipt has such a product.'),
    ).toBeInTheDocument()
    await events.click(button('Clear the search'))
    expect(await link('Add a receipt or an expense')).toBeInTheDocument()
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
    await events.click(await findButton(/^November 10.*−₸6,000/))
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
    expect(screen.getByText(/^Products come from receipts only/)).toBeVisible()
    expect(await link('Add a receipt')).toBeInTheDocument()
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
      expect(screen.getAllByRole('button', { name: /^Today/ })).toHaveLength(
        40,
      ),
    )
  })

  it('offers a statement when there is nothing', async () => {
    open('/expenses/sellers', { ...sampleExpenses(), transactions: [] })
    expect(
      await screen.findByRole('heading', { name: 'Shops will be here' }),
    ).toBeInTheDocument()
    expect(await link('Upload a statement')).toBeInTheDocument()
    expect(screen.queryByLabelText('Find a shop')).not.toBeInTheDocument()
  })

  it('leads to all time when a period has none', async () => {
    const data = sampleExpenses()
    data.transactions = data.transactions.filter(({ id }) => id.endsWith('7'))
    const { events } = open('/expenses/sellers', data)
    expect(
      await screen.findByRole('heading', {
        name: 'No purchases in this month',
      }),
    ).toBeInTheDocument()
    await events.type(screen.getByLabelText('Find a shop'), 'x')
    expect(
      await screen.findByText('There is no such shop in this month.'),
    ).toBeInTheDocument()
    // Clearing keeps the keyboard of a phone open.
    await events.click(button('Clear'))
    expect(screen.getByLabelText('Find a shop')).toHaveFocus()
    await events.click(await findButton('Show all time'))
    expect(await link(/Birch.*₸6,000/)).toBeInTheDocument()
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

  it('lead to the answers and the statements', async () => {
    const { events, router } = open('/expenses/settings')
    expect(await link(/^Statements and banks/)).toHaveAttribute(
      'href',
      '/expenses/upload',
    )
    await events.click(await link(/^Your answers/))
    expect(router.state.location.pathname).toBe('/expenses/rules')
  })
})
