import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExpenseReceiptsCheck } from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import {
  CAFES,
  fakeExpenses,
  fakeRead,
  RECEIPTS_REQUEST,
  sampleExpenses,
  type FakeExpenses,
} from '@/test/fakeExpenses'
import { renderRoute } from '@/test/render'

const download = vi.fn<(name: string, text: string, type: string) => void>()
vi.mock('@/lib/download', () => ({
  downloadText: (name: string, text: string, type: string) =>
    download(name, text, type),
}))

let copied: string[] = []
/** The browser that refuses to copy. */
let refuses = false

beforeEach(() => {
  copied = []
  refuses = false
  download.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const PAGE = '/expenses/assistant'

function open(changes: Partial<FakeExpenses> = {}, path = PAGE) {
  const calls = fakeApi(
    demoUser(),
    fakeExpenses({ ...sampleExpenses(), ...changes }),
  )
  const events = userEvent.setup()
  vi.spyOn(navigator.clipboard, 'writeText').mockImplementation((text) => {
    copied.push(text)
    return refuses ? Promise.reject(new Error('no')) : Promise.resolve()
  })
  return { calls, events, ...renderRoute(path) }
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const findButton = (name: string | RegExp) =>
  screen.findByRole('button', { name })

type Events = ReturnType<typeof userEvent.setup>

async function paste(events: Events, text = '{}') {
  await events.click(await findButton('Paste the text'))
  const sheet = within(await screen.findByRole('dialog'))
  fireEvent.change(sheet.getByLabelText(/assistant.s answer/), {
    target: { value: text },
  })
  await events.click(sheet.getByRole('button', { name: 'Check' }))
}

const bodyOf = (calls: ReturnType<typeof open>['calls'], path: string) =>
  calls.findLast((call) => call.path.endsWith(path))?.body

describe('receipts by an assistant', () => {
  it('is one of the ways to add a receipt, and leads back to them', async () => {
    const { events, router } = open({}, '/expenses/add')
    await events.click(
      await screen.findByRole('link', { name: /^With an assistant/ }),
    )
    expect(router.state.location.pathname).toBe(PAGE)
    // The page before has a way back too: the next one has to be here first.
    await findButton('Copy the request')
    await events.click(screen.getByRole('link', { name: 'Back' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/expenses/add'),
    )
  })

  it('gives the request as a text or a file', async () => {
    const { events } = open()
    refuses = true
    await events.click(await findButton('Copy the request'))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    const text = screen.getByLabelText<HTMLTextAreaElement>(
      /^Text of the request|^The request/,
    )
    await events.click(text)
    expect(text.selectionEnd).toBe(RECEIPTS_REQUEST.length)
    refuses = false
    await events.click(button('Copy the request'))
    expect(await findButton('Copied')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(copied.at(-1)).toBe(RECEIPTS_REQUEST)
    await events.click(button('Download as a file'))
    expect(download).toHaveBeenCalledWith(
      'lifebase-receipts.txt',
      RECEIPTS_REQUEST,
      'text/plain',
    )
  })

  it('reads several files at once, corrects a receipt and adds them', async () => {
    const { calls, events } = open({
      read: {
        receipts: [
          fakeRead(),
          fakeRead({
            seller: null,
            date: null,
            total_minor: null,
            category_id: null,
            items: [],
          }),
          fakeRead({ here: true }),
        ],
      },
      readAdded: { added: 2, matched: 1, skipped: 1, to_review: 1 },
    })
    await findButton('Choose the answer file')
    await events.upload(
      screen.getByLabelText('Choose the answer file', { selector: 'input' }),
      [new File(['{"a": 1}'], 'one.json'), new File(['{"b": 2}'], 'two.json')],
    )
    expect(
      await screen.findByRole('heading', { name: '3 receipts' }),
    ).toBeInTheDocument()
    expect(bodyOf(calls, '/check')).toEqual({ text: '{"a": 1}\n{"b": 2}' })

    // The one that is here is left out, the unread one has to be corrected first.
    const boxes = screen.getAllByRole('checkbox')
    expect(boxes.map((box) => box.getAttribute('aria-checked'))).toEqual([
      'true',
      'true',
      'false',
    ])
    expect(
      screen.getByText('This receipt seems to be here already.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Name the shop. Enter the date. Enter the sum.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Correct the receipts')
    expect(button('Add 2 receipts')).toBeDisabled()

    await events.click(button(/The shop was not read/))
    const sheet = within(await screen.findByRole('dialog'))
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    expect(sheet.getByText(/Enter a sum/)).toBeInTheDocument()
    await events.type(sheet.getByLabelText('Shop'), 'Oak')
    await events.type(sheet.getByLabelText('Sum'), '500')
    fireEvent.change(sheet.getByLabelText('Date'), {
      target: { value: '2026-12-25' },
    })
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    // Tomorrow has not come yet.
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.change(sheet.getByLabelText('Date'), {
      target: { value: '2026-12-23' },
    })
    await events.click(
      sheet.getByRole('button', { name: 'Cafes and restaurants' }),
    )
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )

    // The member knows that the third one is another purchase.
    await events.click(screen.getAllByRole('checkbox')[2])
    await events.click(button('Add 3 receipts'))
    expect(
      await screen.findByText(
        '2 receipts added, 1 of them is attached to a purchase of the statement. 1 was here already. I’ll ask about the rest.',
      ),
    ).toBeInTheDocument()
    expect(bodyOf(calls, '/batch')).toMatchObject({
      receipts: [
        { seller: 'Birch', again: false },
        {
          seller: 'Oak',
          again: false,
          date: '2026-12-23',
          total_minor: 50000,
          category_id: CAFES.id,
        },
        { seller: 'Birch', again: true },
      ],
    })
    expect(
      screen.getByRole('link', { name: 'Answer 1 question' }),
    ).toBeInTheDocument()
    await events.click(button('Upload more receipts'))
    expect(await findButton('Copy the request')).toBeInTheDocument()
  })

  it('shows what a receipt holds and what does not add up', async () => {
    const { events } = open({
      read: {
        receipts: [
          fakeRead({ total_minor: 200000, known: true, date: '2027-01-05' }),
          fakeRead({ refund: true }),
        ],
      },
    })
    await paste(events)
    expect(
      await screen.findByText('The items add up to ₸1,870. Check the receipt.'),
    ).toBeInTheDocument()
    expect(screen.getByText('This day has not come yet.')).toBeInTheDocument()
    expect(screen.getByText('+₸1,870')).toBeInTheDocument()
    await events.click(button(/₸2,000/))
    const sheet = within(await screen.findByRole('dialog'))
    expect(sheet.getByText('Milk 1 l · 2 × ₸560')).toBeInTheDocument()
    expect(sheet.getByText('Product without a name')).toBeInTheDocument()
    // The shop is known: its category is the member's own answer.
    expect(
      sheet.getByText('Category “Groceries”, as you answered before.'),
    ).toBeInTheDocument()
    expect(sheet.queryByRole('group')).not.toBeInTheDocument()
    await events.click(sheet.getByRole('button', { name: 'Cancel' }))
    // Without ticks there is nothing to add.
    for (const box of screen.getAllByRole('checkbox')) await events.click(box)
    expect(button('Add receipts')).toBeDisabled()
  })

  it('asks before leaving and says when saving fails', async () => {
    const { events, router } = open({ read: { receipts: [fakeRead()] } })
    await paste(events)
    await events.click(await findButton('Add 1 receipt'))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await events.click(screen.getByRole('link', { name: 'Back' }))
    const asked = within(await screen.findByRole('dialog'))
    expect(asked.getByText('The receipts are not added yet.')).toBeVisible()
    expect(router.state.location.pathname).toBe(PAGE)
    await events.click(asked.getByRole('button', { name: /Don.t save/ }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/expenses/add'),
    )
  })

  it('goes back for another answer', async () => {
    const { events } = open({ read: { receipts: [fakeRead()] } })
    await paste(events)
    await events.click(await findButton('Load another answer'))
    expect(await findButton('Paste the text')).toBeInTheDocument()
  })

  it.each<[Partial<ExpenseReceiptsCheck>, string]>([
    [{ problem: 'no_json' }, 'The answer has no JSON.'],
    [{ problem: 'cut' }, 'The answer breaks off.'],
    [{ problem: 'cut', near: 'Oak' }, 'breaks off at the receipt of Oak'],
    [{ problem: 'broken' }, 'The JSON has a mistake.'],
    [{ problem: 'broken', line: 7 }, 'a mistake in line 7'],
    [{ problem: 'foreign' }, 'it has no receipts'],
    [{ problem: 'empty' }, 'The answer has no receipts.'],
    [{ problem: 'too_many' }, 'over 100 receipts'],
  ])('explains %o', async (read, text) => {
    const { events } = open({ read })
    await paste(events)
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    await events.click(button(/^Copy the notes/))
    expect(copied[0]).toContain(text)
  })

  it('says when all of them were here already', async () => {
    const { events } = open({
      read: { receipts: [fakeRead()] },
      readAdded: { added: 0, matched: 0, skipped: 1, to_review: 0 },
    })
    await paste(events)
    await events.click(await findButton('Add 1 receipt'))
    expect(
      await screen.findByRole('heading', { name: 'No new receipts' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'To the overview' }),
    ).toBeInTheDocument()
  })

  it('checks the same answer again after the network failed', async () => {
    let online = false
    const { events } = open()
    const answer = vi.mocked(fetch).getMockImplementation()
    vi.mocked(fetch).mockImplementation((...sent) =>
      online || sent[1]?.method !== 'POST'
        ? (answer?.(...sent) ?? Promise.reject(new Error('no answer')))
        : Promise.reject(new Error('offline')),
    )
    await paste(events, '{"receipts": []}')
    expect(await findButton('Try again')).toBeInTheDocument()
    online = true
    await events.click(button('Try again'))
    expect(
      await screen.findByRole('heading', { name: '0 receipts' }),
    ).toBeInTheDocument()
  })

  it('does not send a file that is too big', async () => {
    const { calls, events } = open()
    await findButton('Choose the answer file')
    const picker = screen.getByLabelText('Choose the answer file', {
      selector: 'input',
    })
    for (const length of [1_000_001, 4_000_001]) {
      await events.upload(picker, new File(['x'.repeat(length)], 'big.json'))
      expect(await screen.findByRole('alert')).toHaveTextContent('too big')
    }
    expect(bodyOf(calls, '/check')).toBeUndefined()
  })
})
