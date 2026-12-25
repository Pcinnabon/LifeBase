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
  await events.click(await findButton('Paste a text'))
  const sheet = within(await screen.findByRole('dialog'))
  fireEvent.change(sheet.getByLabelText("The assistant's answer"), {
    target: { value: text },
  })
  await events.click(sheet.getByRole('button', { name: 'Check' }))
}

const bodyOf = (calls: ReturnType<typeof open>['calls'], path: string) =>
  calls.findLast((call) => call.path.endsWith(path))?.body

describe('receipts by an assistant', () => {
  it('is offered next to a statement and a receipt', async () => {
    const { events, router } = open({}, '/expenses')
    await events.click(
      await screen.findByRole('link', { name: 'Upload with an AI assistant' }),
    )
    expect(router.state.location.pathname).toBe(PAGE)
  })

  it('gives the request as a text or a file', async () => {
    const { events } = open()
    refuses = true
    await events.click(await findButton('Copy the request'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Copying failed')
    const text = screen.getByLabelText<HTMLTextAreaElement>('The request')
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
    await findButton('Choose a file')
    await events.upload(
      screen.getByLabelText('Choose a file', { selector: 'input' }),
      [new File(['{"a": 1}'], 'one.json'), new File(['{"b": 2}'], 'two.json')],
    )
    expect(
      await screen.findByRole('heading', { name: '3 receipts found' }),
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
      screen.getByText('Enter the shop. Enter the date. Enter the sum.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Correct the receipts')
    expect(button('Add 2 receipts')).toBeDisabled()

    await events.click(button(/The shop could not be read/))
    const sheet = within(await screen.findByRole('dialog'))
    await events.click(sheet.getByRole('button', { name: 'Done' }))
    expect(sheet.getByText(/Enter a sum/)).toBeInTheDocument()
    await events.type(sheet.getByLabelText('Shop'), 'Oak')
    await events.type(sheet.getByLabelText('Sum'), '500')
    fireEvent.change(sheet.getByLabelText('Date'), {
      target: { value: '2026-12-25' },
    })
    await events.click(sheet.getByRole('button', { name: 'Done' }))
    // Tomorrow has not come yet.
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.change(sheet.getByLabelText('Date'), {
      target: { value: '2026-12-23' },
    })
    await events.click(
      sheet.getByRole('button', { name: 'Cafes and restaurants' }),
    )
    await events.click(sheet.getByRole('button', { name: 'Done' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )

    // The member knows that the third one is another purchase.
    await events.click(screen.getAllByRole('checkbox')[2])
    await events.click(button('Add 3 receipts'))
    expect(await screen.findByRole('status')).toHaveTextContent(
      '2 receipts added. 1 was here already',
    )
    expect(screen.getByText(/1 joined a purchase/)).toBeInTheDocument()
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
    expect(screen.getByRole('link', { name: 'Answer' })).toBeInTheDocument()
    await events.click(button('Upload more'))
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
      await screen.findByText(
        'The products add up to ₸1,870. Compare with the receipt.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('This day has not come yet.')).toBeInTheDocument()
    expect(screen.getByText('+₸1,870')).toBeInTheDocument()
    await events.click(button(/₸2,000/))
    const sheet = within(await screen.findByRole('dialog'))
    expect(sheet.getByText('Milk 1 l')).toBeInTheDocument()
    expect(sheet.getByText('2 × ₸560')).toBeInTheDocument()
    expect(sheet.getByText('Product without a name')).toBeInTheDocument()
    // The shop is known: its category is the member's own answer.
    expect(
      sheet.getByText('Category “Groceries”, as you answered before.'),
    ).toBeInTheDocument()
    expect(sheet.queryByRole('group')).not.toBeInTheDocument()
    await events.click(sheet.getByRole('button', { name: 'Cancel' }))
    // Without ticks there is nothing to add.
    for (const box of screen.getAllByRole('checkbox')) await events.click(box)
    expect(button('Tick receipts')).toBeDisabled()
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
      expect(router.state.location.pathname).toBe('/expenses'),
    )
  })

  it('goes back for another answer', async () => {
    const { events } = open({ read: { receipts: [fakeRead()] } })
    await paste(events)
    await events.click(await findButton('Upload another answer'))
    expect(await findButton('Paste a text')).toBeInTheDocument()
  })

  it.each<[Partial<ExpenseReceiptsCheck>, string]>([
    [{ problem: 'no_json' }, 'There is no JSON here.'],
    [{ problem: 'cut' }, 'The JSON has no end.'],
    [{ problem: 'cut', near: 'Oak' }, 'breaks off at the receipt “Oak”'],
    [{ problem: 'broken' }, 'The JSON has a mistake. Ask'],
    [{ problem: 'broken', line: 7 }, 'a mistake in line 7'],
    [{ problem: 'foreign' }, 'it has no receipts'],
    [{ problem: 'empty' }, 'found no receipts'],
    [{ problem: 'too_many' }, 'up to 100 receipts'],
  ])('explains %o', async (read, text) => {
    const { events } = open({ read })
    await paste(events)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(text)
    await events.click(button('Copy the problem for the assistant'))
    expect(copied).toEqual([alert.textContent])
  })

  it('does not send a file that is too big', async () => {
    const { calls, events } = open()
    await findButton('Choose a file')
    const picker = screen.getByLabelText('Choose a file', { selector: 'input' })
    for (const length of [1_000_001, 4_000_001]) {
      await events.upload(picker, new File(['x'.repeat(length)], 'big.json'))
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The file is too big for receipts.',
      )
    }
    expect(bodyOf(calls, '/check')).toBeUndefined()
  })
})
