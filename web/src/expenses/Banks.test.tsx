import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BankTemplate, ExpenseBankCheck } from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import {
  BANK_REQUEST,
  fakeExpenses,
  FREEDOM,
  sampleExpenses,
  type FakeExpenses,
} from '@/test/fakeExpenses'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

let copied: string[] = []

function open(path: string, changes: Partial<FakeExpenses> = {}) {
  const calls = fakeApi(
    demoUser(),
    fakeExpenses({ ...sampleExpenses(), ...changes }),
  )
  const events = userEvent.setup()
  copied = []
  vi.spyOn(navigator.clipboard, 'writeText').mockImplementation((text) => {
    copied.push(text)
    return Promise.resolve()
  })
  return { calls, events, ...renderRoute(path) }
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const findButton = (name: string | RegExp) =>
  screen.findByRole('button', { name })
const picker = (label: string) =>
  screen.getByLabelText<HTMLInputElement>(label, { selector: 'input' })

const OWN = { id: 'own-1', name: 'Village Bank', own: true }
const PDF = new File(['%PDF'], 'december.pdf', { type: 'application/pdf' })
const ANSWER = new File(['{}'], 'bank.json', { type: 'application/json' })

const TEMPLATE: BankTemplate = {
  bank: 'Village Bank',
  columns: [
    { title: 'Date', holds: 'date' },
    { title: 'Sum', holds: 'amount' },
  ],
}

function found(changes: Partial<ExpenseBankCheck> = {}): ExpenseBankCheck {
  return {
    template: TEMPLATE,
    rows: Array.from({ length: 12 }, (_, index) => ({
      date: '2026-12-24',
      amount_minor: -(index + 1) * 10000,
      currency: 'KZT',
      name: `Shop ${index + 1}`,
      kind: 'expense' as const,
    })),
    count: 42,
    spent_minor: 1250000,
    received_minor: 5000,
    currency: 'KZT',
    first: '2026-12-01',
    last: '2026-12-24',
    unread: 0,
    totals_match: true,
    seen: 'Village Bank\nDate Sum',
    ...changes,
  }
}

type Events = ReturnType<typeof userEvent.setup>

async function load(events: Events) {
  await findButton('Choose a statement')
  await events.upload(picker('Choose a statement'), PDF)
  await events.upload(picker('Choose the answer file'), ANSWER)
}

const uploadsOf = (calls: ReturnType<typeof fakeApi>) =>
  calls
    .filter(({ method }) => method !== 'GET')
    .map(({ method, path }) => `${method} ${path}`)

describe('the bank of a statement', () => {
  it('is chosen from the list, and its steps follow', async () => {
    const { events } = open('/expenses/upload', {
      banks: [FREEDOM, OWN],
      upload: { to_review: 0, statements: [] },
    })
    expect(await findButton('Freedom Bank')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByText(/in the Freedom app/)).toBeInTheDocument()
    await events.click(button(/^Village Bank/))
    expect(
      await screen.findByRole('heading', { name: 'Statement of Village Bank' }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/in the Freedom app/)).not.toBeInTheDocument()

    await events.upload(picker('Choose a file'), PDF)
    await screen.findByText('Statement uploaded')
    const bodies = vi.mocked(fetch).mock.calls.map(([, init]) => init?.body)
    const [form] = bodies.filter((body) => body instanceof FormData)
    expect(form.get('bank')).toBe(OWN.id)
  })

  it('is the one of the last statement', async () => {
    const data = sampleExpenses()
    open('/expenses/upload', {
      banks: [FREEDOM, OWN],
      statements: [
        { ...data.statements[0], account_name: OWN.name, last_digits: '' },
      ],
    })
    expect(await findButton(/^Village Bank/)).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('can be deleted when it is the own one', async () => {
    const { calls, events } = open(`/expenses/upload?bank=${OWN.id}`, {
      banks: [FREEDOM, OWN],
    })
    expect(
      await screen.findByRole('link', { name: 'Update the template' }),
    ).toHaveAttribute('href', `/expenses/banks/${OWN.id}`)
    await events.click(button('Delete the bank'))
    const asked = await screen.findByRole('alertdialog')
    expect(asked).toHaveTextContent('Uploaded transactions stay.')
    await events.click(
      within(asked).getByRole('button', { name: 'Delete the bank' }),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /^Village Bank/ }),
      ).not.toBeInTheDocument(),
    )
    expect(uploadsOf(calls)).toEqual([
      `DELETE /api/v1/expenses/banks/${OWN.id}`,
    ])
  })
})

describe('a new bank', () => {
  it('goes from the request to the transactions', async () => {
    const data = sampleExpenses()
    const { calls, events } = open('/expenses/upload', {
      tried: found(),
      upload: {
        to_review: 1,
        statements: [{ ...data.statements[0], added: 42 }],
      },
    })
    await events.click(
      await screen.findByRole('link', { name: 'My bank is not in the list' }),
    )
    await events.click(await findButton('Copy the request'))
    expect(copied).toEqual([BANK_REQUEST])
    // The answer may come first: it waits for the statement.
    await events.click(button('Paste a text'))
    const sheet = within(await screen.findByRole('dialog'))
    await events.click(sheet.getByLabelText("The assistant's answer"))
    await events.paste('{"bank": "Village Bank"}')
    await events.click(sheet.getByRole('button', { name: 'Check' }))
    expect(
      await screen.findByText(/Now choose the statement in step 1/),
    ).toBeInTheDocument()
    await events.upload(picker('Choose a statement'), PDF)

    expect(
      await screen.findByRole('heading', { name: '42 transactions read' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText("The sums match the bank's totals."),
    ).toBeInTheDocument()
    expect(screen.getByText('Shop 10')).toBeInTheDocument()
    expect(screen.queryByText('Shop 11')).not.toBeInTheDocument()
    await events.click(button('Show more'))
    expect(screen.getByText('Shop 12')).toBeInTheDocument()

    const name = screen.getByLabelText('Name of the bank')
    await events.clear(name)
    expect(button(/^Save the bank/)).toBeDisabled()
    await events.type(name, 'My bank')
    await events.click(button('Save the bank and add 42 transactions'))
    expect(await screen.findByText(/42 transactions added/)).toBeInTheDocument()
    expect(uploadsOf(calls)).toEqual([
      'POST /api/v1/expenses/banks/check',
      'POST /api/v1/expenses/banks',
      'POST /api/v1/expenses/statements',
    ])
    expect(
      calls.find(
        ({ method, path }) =>
          method === 'POST' && path === '/api/v1/expenses/banks',
      )?.body,
    ).toEqual({ template: { ...TEMPLATE, bank: 'My bank' } })
  })

  it('is kept once when its statement fails', async () => {
    const { calls, events } = open('/expenses/banks/new', { tried: found() })
    await load(events)
    await events.click(await findButton(/^Save the bank/))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This does not look like a statement of this bank',
    )
    await events.click(button(/^Save the bank/))
    await waitFor(() =>
      expect(uploadsOf(calls)).toEqual([
        'POST /api/v1/expenses/banks/check',
        'POST /api/v1/expenses/banks',
        'POST /api/v1/expenses/statements',
        'POST /api/v1/expenses/statements',
      ]),
    )
  })

  it('shows what does not add up and gives notes for the assistant', async () => {
    const { events } = open('/expenses/banks/new', {
      tried: found({ unread: 2, totals_match: false }),
    })
    await load(events)
    expect(await screen.findByRole('status')).toHaveTextContent(
      "2 rows could not be read. The sums do not match the bank's totals",
    )
    await events.click(button('Copy the notes for the assistant'))
    expect(copied[0]).toContain('42 transactions were read.')
    expect(copied[0]).toContain('2 rows have a date')
    expect(copied[0]).toContain('The sums do not match the totals')
    expect(copied[0]).toContain('Village Bank\nDate Sum')
    expect(button('Save anyway')).toBeEnabled()
    // Back for a corrected answer: the statement is still here.
    await events.click(button('Upload another answer'))
    expect(await screen.findByText('december.pdf')).toBeInTheDocument()
  })

  it('says when there are no totals to compare with', async () => {
    const { events } = open('/expenses/banks/new', {
      tried: found({ totals_match: null }),
    })
    await load(events)
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Check the sums and a few transactions yourself.',
    )
  })

  it.each([
    [{ problem: 'no_json' }, 'There is no JSON here'],
    [{ problem: 'cut' }, 'The JSON has no end'],
    [{ problem: 'broken' }, 'The JSON has a mistake. '],
    [{ problem: 'broken', line: 7 }, 'in line 7'],
    [{ problem: 'foreign' }, 'no template of a bank'],
    [
      { problem: 'invalid', mistakes: ['columns.0.holds: wrong'] },
      'The template has mistakes',
    ],
    [{ problem: 'nothing_read', seen: 'Text' }, 'No transactions were found'],
  ] as const)('says what is wrong with the answer: %o', async (tried, text) => {
    const { events } = open('/expenses/banks/new', {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `as const` made it readonly
      tried: tried as Partial<ExpenseBankCheck>,
    })
    await load(events)
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    await events.click(button('Copy the problem for the assistant'))
    expect(copied[0]).toContain('LifeBase tried your template')
    if ('mistakes' in tried) expect(copied[0]).toContain(tried.mistakes[0])
  })

  it('does not blame the template for a scan', async () => {
    const { events } = open('/expenses/banks/new', {
      tried: { problem: 'nothing_read', seen: ' ' },
    })
    await load(events)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'it is a scan or a photo',
    )
    expect(
      screen.queryByRole('button', { name: /for the assistant/ }),
    ).not.toBeInTheDocument()
  })

  it('does not send an answer that is too big', async () => {
    const { calls, events } = open('/expenses/banks/new')
    await findButton('Choose a statement')
    await events.upload(picker('Choose a statement'), PDF)
    for (const length of [50_001, 200_001]) {
      // oxlint-disable-next-line no-await-in-loop -- one after another
      await events.upload(
        picker('Choose the answer file'),
        new File(['x'.repeat(length)], 'big.json'),
      )
      expect(
        // oxlint-disable-next-line no-await-in-loop -- one after another
        await screen.findByText('The file is too big for a template.'),
      ).toBeInTheDocument()
    }
    expect(uploadsOf(calls)).toEqual([])
  })
})

it('a new template takes the place of the old one', async () => {
  const { calls, events } = open(`/expenses/banks/${OWN.id}`, {
    banks: [FREEDOM, OWN],
    tried: found(),
  })
  expect(
    await screen.findByRole('heading', { name: 'New template' }),
  ).toBeInTheDocument()
  await load(events)
  await events.click(await findButton('Save the template'))
  expect(await screen.findByText('Template saved')).toBeInTheDocument()
  expect(uploadsOf(calls)).toEqual([
    'POST /api/v1/expenses/banks/check',
    `PUT /api/v1/expenses/banks/${OWN.id}`,
  ])
  await events.click(screen.getByRole('link', { name: 'To uploading' }))
  expect(await findButton(/^Village Bank/)).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})
