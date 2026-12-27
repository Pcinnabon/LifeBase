import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ExpenseStatementCheck } from '@/api/generated'
import { json } from '@/test/fakeApi'
import {
  fakeImport,
  FREEDOM,
  sampleExpenses,
  STATEMENT_REQUEST,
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
import { unreliable } from '@/test/unreliable'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const PAGE = '/expenses/upload'
const PDF = new File(['%PDF'], 'november.pdf', { type: 'application/pdf' })
const ANSWER = new File(['{"found": []}'], 'answer.json')

type Events = ReturnType<typeof openExpenses>['events']

async function choose(events: Events) {
  await findButton('Choose a file')
  await events.upload(picker('Choose a file'), PDF)
}

const PARTLY = fakeImport({
  status: 'partly',
  added: 0,
  gap_minor: 185000,
  lines: Array.from({ length: 5 }, (_, index) => ({
    text: `0${index + 1}.11.2026 #,## Shop ${index + 1}`,
    problem: 'misprinted' as const,
  })),
  lines_total: 5,
  request: STATEMENT_REQUEST,
})

describe('a statement', () => {
  it('is added, and its questions follow', async () => {
    const { events, router } = openExpenses(PAGE, {
      uploads: [fakeImport({ to_review: 3, questions: 2 })],
    })
    await choose(events)
    expect(await findTitle('Statement uploaded')).toBeInTheDocument()
    expect(
      screen.getByText(/^Freedom · •• 1234 · November 1/),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        /^12 transactions added, the sum matches.*9 are sorted by category/,
      ),
    ).toBeInTheDocument()
    expect(lastForm()).toMatchObject({ bank: FREEDOM.id })
    expect(await findLink('Later, to the overview')).toHaveAttribute(
      'href',
      '/expenses?month=2026-11',
    )
    await events.click(await findLink('Answer 2 questions'))
    expect(router.state.location.pathname).toBe('/expenses/questions')
  })

  it('leads to its month when nothing is asked', async () => {
    const { events } = openExpenses(PAGE, {
      uploads: [fakeImport({ repeated: 4 }), fakeImport({ added: 0 })],
    })
    await choose(events)
    expect(
      await screen.findByText(
        /12 transactions added, 4 more were here already.*All of them are sorted/,
      ),
    ).toBeInTheDocument()
    expect(await findLink('To November’s overview')).toHaveAttribute(
      'href',
      '/expenses?month=2026-11',
    )
    await events.click(button('Upload another one'))
    // The same one once more.
    await choose(events)
    expect(await findTitle('Nothing new')).toBeInTheDocument()
    await events.click(button('Choose another file'))
    expect(await findButton('Choose a file')).toBeInTheDocument()
  })

  it('that was read in part is added only when the member says so', async () => {
    const { data, events } = openExpenses(PAGE, {
      uploads: [PARTLY, fakeImport({ gap_minor: 185000, lines_total: 5 })],
    })
    await choose(events)
    expect(await findTitle('Not everything was read')).toBeInTheDocument()
    expect(
      screen.getByText(/^₸1,850 is missing from the bank’s total/),
    ).toBeInTheDocument()
    expect(data.statements).toHaveLength(1)
    expect(screen.getAllByText('The sum is misprinted')).toHaveLength(3)
    await events.click(button('2 more'))
    expect(screen.getAllByText('The sum is misprinted')).toHaveLength(5)

    await events.click(button('Add it as it is'))
    expect(await findTitle('Transactions added')).toBeInTheDocument()
    expect(lastForm()).toMatchObject({ as_is: 'true' })
    expect(await findLink('Write it down')).toHaveAttribute(
      'href',
      '/expenses/add?manual=',
    )
  })

  it('can be left out', async () => {
    const { data, events } = openExpenses(PAGE, { uploads: [PARTLY] })
    await choose(events)
    await events.click(await findButton('Don’t add'))
    expect(await findButton('Choose a file')).toBeInTheDocument()
    expect(data.statements).toHaveLength(1)
  })

  it.each([
    [{ gap_minor: -5000 }, /₸50 more than the bank’s total\. This is/],
    [
      { gap_minor: 5000, lines: [], lines_total: 0 },
      /but the statement does not show which transaction it is/,
    ],
    [
      { gap_minor: -5000, lines: [], lines_total: 0 },
      /but the statement does not show which transaction is wrong/,
    ],
    [{ gap_minor: null }, 'This is what could not be read.'],
  ])('says what is wrong: %o', async (changes, text) => {
    const { events } = openExpenses(PAGE, {
      uploads: [{ ...PARTLY, ...changes }],
    })
    await choose(events)
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it('is completed with an assistant', async () => {
    const { copied, events } = openExpenses(PAGE, {
      uploads: [PARTLY, fakeImport()],
      found: {
        whole: true,
        gap_minor: 0,
        found: [
          {
            date: '2026-11-03',
            amount_minor: -185000,
            currency: 'KZT',
            name: 'Oak shop',
          },
        ],
        found_total: 1,
      },
    })
    await choose(events)
    await events.click(await findButton('Fix it with an assistant'))
    await events.click(await findButton('Copy the request'))
    expect(copied).toEqual([STATEMENT_REQUEST])
    await events.upload(picker('Choose the answer file'), ANSWER)
    expect(await findTitle('Everything adds up')).toBeInTheDocument()
    expect(screen.getByText('Oak shop')).toBeInTheDocument()
    await events.click(button('Load another answer'))
    await events.upload(picker('Choose the answer file'), ANSWER)
    await events.click(await findButton('Add the transactions'))
    expect(await findTitle('Statement uploaded')).toBeInTheDocument()
    expect(lastForm()).toMatchObject({ answer: '{"found": []}' })
  })

  it.each<[Partial<ExpenseStatementCheck>, string]>([
    [{ problem: 'no_json' }, 'The answer has no JSON.'],
    [{ problem: 'cut' }, 'The answer breaks off.'],
    [{ problem: 'broken', line: 7 }, 'a mistake in line 7'],
    [{ problem: 'foreign' }, 'it has no transactions'],
    [
      { problem: 'invalid', mistakes: ['columns.0: wrong'] },
      'The template has mistakes.',
    ],
    [{ problem: 'too_many' }, 'too many transactions'],
    [
      { problem: 'nothing_new', gap_minor: 185000 },
      'no new transactions of the statement',
    ],
    [
      {
        gap_minor: 60000,
        found: [
          {
            date: '2026-11-03',
            amount_minor: -125000,
            currency: 'KZT',
            name: 'Oak shop',
          },
        ],
        refused: [
          {
            date: '2026-11-04',
            amount_minor: -700,
            currency: 'KZT',
            name: 'Pine shop',
          },
        ],
        seen: 'Freedom',
      },
      '₸600 is still missing',
    ],
  ])('says what is wrong with the answer: %o', async (found, text) => {
    const { copied, events } = openExpenses(PAGE, {
      uploads: [PARTLY, fakeImport({ gap_minor: 60000 })],
      found,
    })
    await choose(events)
    await events.click(await findButton('Fix it with an assistant'))
    await events.upload(picker('Choose the answer file'), ANSWER)
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    await events.click(button('Copy the notes'))
    expect(copied[0]).toContain(text)
    for (const { name } of [...(found.found ?? []), ...(found.refused ?? [])]) {
      expect(copied[0]).toContain(name)
    }
    if (found.mistakes) expect(copied[0]).toContain(found.mistakes[0])
    // What did help is added, an answer of no use is not sent.
    await events.click(button('Add it as it is'))
    expect(await findTitle('Transactions added')).toBeInTheDocument()
    expect('answer' in lastForm()).toBe(!found.problem)
  })

  it('that did not fit is a page with a way out', async () => {
    const { events, router } = openExpenses(PAGE)
    await choose(events)
    expect(
      await findTitle('This is not a statement of Freedom'),
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Nothing was added.')
    // Back returns to the form, not to the overview.
    void router.navigate(-1)
    expect(await findButton('Choose a file')).toBeInTheDocument()
    await choose(events)
    await events.click(await findButton('Choose another bank'))
    expect(await findButton('Choose a file')).toBeInTheDocument()
  })

  it.each([
    ['statement_locked', 'The file has a password'],
    ['statement_no_text', 'The file has no text'],
    ['statement_empty', 'The statement has no transactions'],
    ['file_too_large', 'The file is too big'],
  ])('says why it was refused: %s', async (code, title) => {
    const { events } = openExpenses(
      PAGE,
      {},
      {
        before: ({ method }) =>
          method === 'POST' ? json(400, { error: { code } }) : undefined,
      },
    )
    await choose(events)
    expect(await findTitle(title)).toBeInTheDocument()
  })

  it('is sent again after the network failed', async () => {
    let online = false
    const { events } = openExpenses(
      PAGE,
      { uploads: [fakeImport()] },
      {
        before: ({ method }) =>
          method === 'POST' && !online
            ? Promise.reject(new Error('offline'))
            : undefined,
      },
    )
    await choose(events)
    expect(await findTitle('The upload failed')).toBeInTheDocument()
    online = true
    // The file is still chosen.
    await events.click(button('Try again'))
    expect(await findTitle('Statement uploaded')).toBeInTheDocument()
  })
})

describe('uploaded statements', () => {
  it('open with their details and can be undone', async () => {
    const { calls, events } = openExpenses(PAGE)
    await events.click(await findButton(/7 transactions/))
    const sheet = within(await screen.findByRole('dialog'))
    expect(sheet.getByText('Match')).toBeInTheDocument()
    expect(
      sheet.getByRole('link', { name: 'Show the transactions' }),
    ).toHaveAttribute('href', '/expenses/transactions?month=2026-12')
    await events.click(sheet.getByRole('button', { name: 'Undo the upload' }))
    const asked = within(await screen.findByRole('alertdialog'))
    expect(
      asked.getByText(/^7 transactions of this statement will be deleted/),
    ).toBeInTheDocument()
    await events.click(asked.getByRole('button', { name: 'Undo the upload' }))
    expect(await screen.findByText('Upload undone')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByText('Uploaded statements')).not.toBeInTheDocument(),
    )
    expect(requestsOf(calls)).toHaveLength(1)
  })

  // https://github.com/Pcinnabon/LifeBase/issues/372
  unreliable('are on a page of their own when there are many', async () => {
    const [one] = sampleExpenses().statements
    const statements = Array.from({ length: 25 }, (_, index) => ({
      ...one,
      id: `statement-${index}`,
      added: index + 1,
      gap_minor: index === 0 ? 5000 : index === 1 ? -5000 : null,
      period_first: index < 5 ? '2026-12-01' : '2025-12-01',
      period_last: index < 5 ? '2026-12-31' : '2025-12-31',
    }))
    const { events } = openExpenses(PAGE, { statements })
    await events.click(await findLink('Show all · 25'))
    await events.click(await findButton(/1234 ?1 transaction$/))
    expect(await screen.findByText('₸50 is missing')).toBeInTheDocument()
    await events.click(button('Close'))
    await events.click(await findButton(/1234 ?2 transactions$/))
    expect(await screen.findByText('₸50 too much')).toBeInTheDocument()
    await events.click(button('Close'))
    expect(await findTitle('2026')).toBeInTheDocument()
    expect(await findTitle('2025')).toBeInTheDocument()
  })

  it('say when there are none', async () => {
    openExpenses('/expenses/uploads', { statements: [] })
    expect(await findTitle('No statements yet')).toBeInTheDocument()
  })
})

describe('a statement for a connected assistant', () => {
  const waiting = {
    id: 'waits',
    name: 'november.pdf',
    bank: FREEDOM.id,
    created_at: '2026-12-24T12:00:00Z',
    expires_at: '2026-12-25T12:00:00Z',
  }
  /** One assistant is connected; the list has what was handed to it. */
  const withAssistant = (connected = 1) => {
    let files: (typeof waiting)[] = []
    return ({ method, path }: { method: string; path: string }) => {
      if (path.startsWith('/api/v1/assistant/connections'))
        return json(200, { items: [], total: connected, address: '' })
      if (!path.startsWith('/api/v1/expenses/waiting-statements'))
        return undefined
      if (method === 'POST') files = [waiting]
      if (method === 'DELETE') files = []
      return method === 'GET'
        ? json(200, { items: files, total: files.length })
        : method === 'POST'
          ? json(201, waiting)
          : new Response(null, { status: 204 })
    }
  }

  it('waits after it was read in part, and can be taken back', async () => {
    const { events, copied } = openExpenses(
      PAGE,
      { uploads: [PARTLY] },
      { before: withAssistant() },
    )
    await choose(events)
    await events.click(await findButton('Hand to my assistant'))
    expect(await findTitle('Waiting for your assistant')).toBeInTheDocument()
    expect(lastForm()).toMatchObject({ bank: FREEDOM.id })
    await events.click(button('Copy the message'))
    expect(copied.at(-1)).toMatch(/^Finish the statement/)

    await events.click(await findLink(/overview/i))
    await events.click(await findLink(/statement/i))
    await events.click(await findButton(/november\.pdf/))
    await events.click(await findButton('Take back'))
    await waitFor(() =>
      expect(screen.queryByText('november.pdf')).not.toBeInTheDocument(),
    )
  })

  it('is not offered when no assistant is connected', async () => {
    const { events } = openExpenses(
      PAGE,
      { uploads: [PARTLY] },
      { before: withAssistant(0) },
    )
    await choose(events)
    await findTitle('Not everything was read')
    expect(
      screen.queryByRole('button', { name: 'Hand to my assistant' }),
    ).toBeNull()
  })
})
