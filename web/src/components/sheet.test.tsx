import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dialog, DialogContent, DialogTitle } from './ui/dialog'

const HEIGHT = 400

function screenOf(phone: boolean) {
  vi.stubGlobal('matchMedia', () => ({
    matches: phone,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

beforeEach(() => {
  screenOf(true)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(HEIGHT)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function Sheet({
  refuses = false,
  ...props
}: {
  /** The page keeps the window open, as while it saves. */
  refuses?: boolean
  swipe?: boolean
  showCloseButton?: boolean
}) {
  const [open, setOpen] = useState(true)
  return (
    <Dialog open={open} onOpenChange={(next) => setOpen(refuses || next)}>
      <DialogContent sheet aria-describedby={undefined} {...props}>
        <DialogTitle>Label</DialogTitle>
        <div data-testid="list">Colours</div>
      </DialogContent>
    </Dialog>
  )
}

/** A finger that goes through the points `[x, y]`, one every `every` milliseconds. */
function swipe(
  target: Element,
  points: readonly (readonly [number, number])[],
  every = 100,
) {
  const send = (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    index: number,
    time: number,
  ) => {
    const [clientX, clientY] = points[index]
    const touch = { clientX, clientY }
    const event = createEvent[type](target, {
      touches: type === 'touchEnd' ? [] : [touch],
      changedTouches: [touch],
    })
    Object.defineProperty(event, 'timeStamp', { value: time })
    fireEvent(target, event)
  }
  send('touchStart', 0, 0)
  for (let index = 1; index < points.length; index++) {
    send('touchMove', index, index * every)
  }
  return {
    end: () => send('touchEnd', points.length - 1, points.length * every),
  }
}

/** Lets the frame pass in which a refused close brings the sheet back. */
const nextFrame = () =>
  act(async () => {
    await new Promise((resolve) => {
      requestAnimationFrame(resolve)
    })
  })

describe('a sheet on a phone', () => {
  it('follows the finger down and closes when it is let go low enough', async () => {
    render(<Sheet />)
    const sheet = screen.getByRole('dialog')
    const { end } = swipe(screen.getByText('Label'), [
      [100, 100],
      [100, 110],
      [102, 260],
    ])
    expect(sheet.style.translate).toBe('0px 150px')
    end()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('comes back when it was pulled only a little', async () => {
    render(<Sheet />)
    const sheet = screen.getByRole('dialog')
    const { end } = swipe(screen.getByText('Label'), [
      [100, 100],
      [100, 110],
      [100, 170],
    ])
    expect(sheet.style.translate).toBe('0px 60px')
    end()
    expect(sheet).toBeInTheDocument()
    expect(sheet.style.translate).toBe('')
  })

  it('closes on a short quick pull', async () => {
    render(<Sheet />)
    const { end } = swipe(
      screen.getByText('Label'),
      [
        [100, 100],
        [100, 110],
        [100, 150],
      ],
      16,
    )
    end()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('stays when it is thrown back up', () => {
    render(<Sheet />)
    const { end } = swipe(
      screen.getByText('Label'),
      [
        [100, 100],
        [100, 110],
        [100, 390],
        [100, 330],
        [100, 270],
        [100, 260],
      ],
      45,
    )
    end()
    expect(screen.getByRole('dialog').style.translate).toBe('')
  })

  it('leaves a finger that goes up or sideways alone', async () => {
    render(<Sheet />)
    for (const to of [
      [100, 20],
      [300, 130],
    ] as const) {
      const { end } = swipe(screen.getByText('Label'), [
        [100, 100],
        to,
        [to[0], 400],
      ])
      expect(screen.getByRole('dialog').style.translate).toBe('')
      end()
    }
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('scrolls its content back first, but always follows the handle', async () => {
    render(<Sheet />)
    const list = screen.getByTestId('list')
    list.scrollTop = 50
    const down = [
      [100, 100],
      [100, 110],
      [100, 300],
    ] as const
    const { end } = swipe(list, down)
    expect(screen.getByRole('dialog').style.translate).toBe('')
    end()
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    screen.getByRole('dialog').scrollTop = 50
    const handle = swipe(screen.getByRole('button', { name: 'Close' }), down)
    handle.end()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('comes back when the page does not let it close', async () => {
    render(<Sheet refuses />)
    const sheet = screen.getByRole('dialog')
    const { end } = swipe(screen.getByText('Label'), [
      [100, 100],
      [100, 110],
      [100, 300],
    ])
    end()
    await nextFrame()
    expect(sheet).toBeInTheDocument()
    expect(sheet.style.translate).toBe('')
  })

  it('has a handle that closes it for a tap, a keyboard and a screen reader', async () => {
    render(<Sheet showCloseButton />)
    // One way out, not a handle and a cross.
    const handle = screen.getByRole('button', { name: 'Close' })
    expect(handle).toHaveAttribute('data-slot', 'sheet-handle')
    await userEvent.tab()
    expect(handle).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('stays where it is when a swipe would lose a long form', async () => {
    render(<Sheet swipe={false} />)
    const { end } = swipe(screen.getByText('Label'), [
      [100, 100],
      [100, 110],
      [100, 300],
    ])
    end()
    expect(screen.getByRole('dialog').style.translate).toBe('')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('a sheet on a wider screen', () => {
  it('does not follow a finger and has a cross instead of the handle', async () => {
    screenOf(false)
    render(<Sheet showCloseButton />)
    const { end } = swipe(screen.getByText('Label'), [
      [100, 100],
      [100, 110],
      [100, 300],
    ])
    end()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
