import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BankTemplate, ExpenseBankCheck } from '@/api/generated'
import {
  BANK_REQUEST,
  fakeImport,
  FREEDOM,
  sampleExpenses,
} from '@/test/fakeExpenses'
import {
  button,
  findButton,
  findLink,
  findTitle,
  lastForm,
  openExpenses,
  picker,
  requestsOf,
} from '@/test/openExpenses'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const PAGE = '/expenses/banks/new'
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
    whole: true,
    gap_minor: 0,
    seen: 'Village Bank\nDate Sum',
    ...changes,
  }
}

type Events = ReturnType<typeof openExpenses>['events']

async function load(events: Events) {
  await findButton('Choose a statement')
  await events.upload(picker('Choose a statement'), PDF)
  await events.upload(picker('Choose the answer file'), ANSWER)
}

describe('the bank of a statement', () => {
  it('is chosen from the list, and its steps follow', async () => {
    const { events } = openExpenses('/expenses/upload', {
      banks: [FREEDOM, OWN],
      uploads: [fakeImport()],
    })
    expect(await findButton('Freedom Bank')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(
      screen.getByText('Open the card in the Freedom app'),
    ).toBeInTheDocument()
    await events.click(button(/^Village Bank/))
    expect(await screen.findByText('Order a statement')).toBeInTheDocument()
    expect(
      screen.queryByText('Open the card in the Freedom app'),
    ).not.toBeInTheDocument()

    await events.upload(picker('Choose a file'), PDF)
    await findTitle('Statement uploaded')
    expect(lastForm()).toMatchObject({ bank: OWN.id })
  })

  it('is the one of the last statement', async () => {
    const [one] = sampleExpenses().statements
    openExpenses('/expenses/upload', {
      banks: [FREEDOM, OWN],
      statements: [{ ...one, account_name: OWN.name, last_digits: '' }],
    })
    expect(await findButton(/^Village Bank/)).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('can be deleted when it is the own one', async () => {
    const { calls, events } = openExpenses(`/expenses/upload?bank=${OWN.id}`, {
      banks: [FREEDOM, OWN],
    })
    await events.click(await findButton('Delete the bank'))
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
    expect(requestsOf(calls)).toEqual([
      `DELETE /api/v1/expenses/banks/${OWN.id}`,
    ])
  })
})

describe('a new bank', () => {
  it('goes from the request to the transactions', async () => {
    const { calls, copied, events } = openExpenses('/expenses/upload', {
      tried: found(),
      uploads: [fakeImport({ added: 42, to_review: 1, questions: 1 })],
    })
    await events.click(await findLink('My bank is not in the list'))
    await events.click(await findButton('Copy the request'))
    expect(copied).toEqual([BANK_REQUEST])
    // The answer may come first: it waits for the statement.
    await events.click(button('Paste the text'))
    const sheet = within(await screen.findByRole('dialog'))
    await events.click(sheet.getByLabelText(/assistant.s answer/))
    await events.paste('{"bank": "Village Bank"}')
    await events.click(sheet.getByRole('button', { name: 'Check' }))
    expect(
      await screen.findByText(/Now choose the statement in step 1/),
    ).toBeInTheDocument()
    await events.upload(picker('Choose a statement'), PDF)

    expect(await findTitle('Everything adds up')).toBeInTheDocument()
    expect(screen.getByText(/the template reads right/)).toBeInTheDocument()
    expect(screen.getByText('₸12,500')).toBeInTheDocument()
    const name = screen.getByLabelText('Name of the bank')
    await events.clear(name)
    expect(button('Save the bank and add them')).toBeDisabled()
    await events.type(name, 'My bank')
    await events.click(button('Save the bank and add them'))
    expect(await findTitle('Statement uploaded')).toBeInTheDocument()
    expect(await findLink('Answer 1 question')).toBeInTheDocument()
    expect(requestsOf(calls)).toEqual([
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
    const { calls, events } = openExpenses(PAGE, { tried: found() })
    await load(events)
    await events.click(await findButton('Save the bank and add them'))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await events.click(button('Save the bank and add them'))
    await waitFor(() =>
      expect(requestsOf(calls)).toEqual([
        'POST /api/v1/expenses/banks/check',
        'POST /api/v1/expenses/banks',
        'POST /api/v1/expenses/statements',
        'POST /api/v1/expenses/statements',
      ]),
    )
  })

  it('that does not add up is corrected, or added as it is', async () => {
    const { calls, copied, events } = openExpenses(PAGE, {
      tried: found({
        whole: false,
        gap_minor: 185000,
        lines_total: 2,
        lines: [
          { text: '01.12 ? Shop', problem: 'no_sum' },
          { text: '02.12 ? Shop', problem: 'no_sum' },
        ],
      }),
      uploads: [fakeImport({ gap_minor: 185000, lines_total: 2 })],
    })
    await load(events)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '₸1,850 is missing from the bank’s total.',
    )
    await events.click(button(/^Copy the notes/))
    expect(copied[0]).toContain('₸1,850')
    expect(copied[0]).toContain('42')
    expect(copied[0]).toContain('Village Bank\nDate Sum')
    // The statement is still here for a corrected answer.
    expect(screen.getByText('december.pdf')).toBeInTheDocument()
    await events.click(button('Add it as it is'))
    expect(await findTitle('Transactions added')).toBeInTheDocument()
    expect(lastForm()).toMatchObject({ as_is: 'true' })
    expect(requestsOf(calls)).toContain('POST /api/v1/expenses/banks')
  })

  it('says when there is no total to compare with', async () => {
    const { events } = openExpenses(PAGE, {
      tried: found({ gap_minor: null }),
    })
    await load(events)
    expect(await findTitle('The statement is read')).toBeInTheDocument()
    expect(screen.getByText(/^Compare a few transactions/)).toBeInTheDocument()
    // Leaving it now would lose the template.
    await events.click(await findLink('Back'))
    expect(
      await screen.findByText('The bank is not saved yet.'),
    ).toBeInTheDocument()
  })

  it.each([
    [{ problem: 'no_json' }, 'The answer has no JSON.'],
    [{ problem: 'cut' }, 'The answer breaks off.'],
    [{ problem: 'broken' }, 'The JSON has a mistake.'],
    [{ problem: 'broken', line: 7 }, 'in line 7'],
    [{ problem: 'foreign' }, 'no template of a bank'],
    [
      { problem: 'invalid', mistakes: ['columns.0.holds: wrong'] },
      'The template has mistakes',
    ],
    [{ problem: 'nothing_read', seen: 'Text' }, 'No transactions could be'],
  ] as const)('says what is wrong with the answer: %o', async (tried, text) => {
    const { copied, events } = openExpenses(PAGE, {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `as const` made it readonly
      tried: tried as Partial<ExpenseBankCheck>,
    })
    await load(events)
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    await events.click(button(/^Copy the notes/))
    expect(copied[0]).toContain(text)
    if ('mistakes' in tried) expect(copied[0]).toContain(tried.mistakes[0])
  })

  it('does not send an answer that is too big', async () => {
    const { calls, events } = openExpenses(PAGE)
    await findButton('Choose a statement')
    await events.upload(picker('Choose a statement'), PDF)
    for (const length of [50_001, 200_001]) {
      // oxlint-disable-next-line no-await-in-loop -- one after another
      await events.upload(
        picker('Choose the answer file'),
        new File(['x'.repeat(length)], 'big.json'),
      )
      // oxlint-disable-next-line no-await-in-loop -- one after another
      expect(await screen.findByRole('alert')).toHaveTextContent('too big')
    }
    expect(requestsOf(calls)).toEqual([])
  })
})
