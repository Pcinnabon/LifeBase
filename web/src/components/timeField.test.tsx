import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { chooseTime } from '@/test/chooseTime'
import { TimeField } from './TimeField'

const ROW = 48

function Form({
  initial = '',
  onSubmit = () => {},
  ...props
}: {
  initial?: string
  onSubmit?: () => void
  title?: string
  required?: boolean
}) {
  const [time, setTime] = useState(initial)
  return (
    <form onSubmit={onSubmit}>
      <TimeField label="Start" value={time} onChange={setTime} {...props} />
      <output>{time || 'none'}</output>
    </form>
  )
}

const field = () => screen.getByLabelText('Start')
const wheel = (name: string) => screen.getByRole('listbox', { name })
const chosen = (name: string) =>
  within(wheel(name)).getByRole('option', { selected: true }).textContent
const done = () => screen.getByRole('button', { name: 'Done' })

/** Lets the wheels have a height, which jsdom does not lay out. */
function layOut() {
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(
    function (this: Element) {
      return (this.childElementCount + 4) * ROW
    },
  )
}

/** The wheel under a finger comes to rest at this height. */
function scroll(name: string, top: number) {
  const element = wheel(name)
  fireEvent.pointerDown(element)
  element.scrollTop = top
  fireEvent.scroll(element)
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('a time field', () => {
  it('says its name and its time', () => {
    render(<Form initial="09:05" />)
    expect(field()).toHaveAccessibleName('Start 09:05')
    expect(field()).toHaveTextContent('09:05')
  })

  it('says that no time is set', () => {
    render(<Form />)
    expect(field()).toHaveAccessibleName('Start not set')
  })

  it('takes the numbers that were tapped', async () => {
    const events = userEvent.setup()
    render(<Form initial="09:05" />)
    await chooseTime(events, field(), '18:47')
    expect(screen.getByRole('status')).toHaveTextContent('18:47')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('starts at the next full hour when it is empty', async () => {
    vi.setSystemTime(new Date(2027, 0, 2, 14, 35))
    const events = userEvent.setup()
    render(<Form />)
    await events.click(field())
    expect([chosen('Hours'), chosen('Minutes')]).toEqual(['15', '00'])
  })

  it('changes nothing until Done is pressed', async () => {
    const events = userEvent.setup()
    render(<Form initial="09:05" />)
    await events.click(field())
    await events.click(within(wheel('Hours')).getByText('11'))
    await events.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('09:05')
  })

  it('can be emptied, unless a time is required', async () => {
    const events = userEvent.setup()
    const { unmount } = render(<Form initial="09:05" />)
    await events.click(field())
    await events.click(screen.getByRole('button', { name: 'No time' }))
    expect(screen.getByRole('status')).toHaveTextContent('none')
    unmount()

    render(<Form initial="09:05" required title="Start of work" />)
    await events.click(field())
    expect(
      screen.getByRole('dialog', { name: 'Start of work' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'No time' }),
    ).not.toBeInTheDocument()
  })

  it('does not send the form it stands in', async () => {
    const onSubmit = vi.fn()
    const events = userEvent.setup()
    render(<Form initial="09:05" onSubmit={onSubmit} />)
    await events.click(field())
    await events.keyboard('{Enter}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

describe('the wheels of a time', () => {
  async function open(initial = '09:05') {
    const events = userEvent.setup()
    render(<Form initial={initial} />)
    await events.click(field())
    return events
  }

  it('can be typed as four digits', async () => {
    const events = await open()
    await events.keyboard('1830{Enter}')
    expect(screen.getByRole('status')).toHaveTextContent('18:30')
  })

  it('go on to the minutes when no second digit can follow', async () => {
    const events = await open()
    await events.keyboard('7')
    expect(wheel('Minutes')).toHaveFocus()
    await events.keyboard('8{Enter}')
    expect(screen.getByRole('status')).toHaveTextContent('07:08')
  })

  it('turn with the arrow keys and stop at the ends', async () => {
    const events = await open('22:58')
    await events.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(chosen('Hours')).toBe('23')
    await events.keyboard('{Home}{ArrowUp}')
    expect(chosen('Hours')).toBe('00')
    await events.tab()
    await events.keyboard('{End}')
    expect(chosen('Minutes')).toBe('59')
  })

  it('stand at the time of the field', async () => {
    layOut()
    await open()
    expect(wheel('Hours').scrollTop).toBe(9 * ROW)
    expect(wheel('Minutes').scrollTop).toBe(5 * ROW)
  })

  it('choose what a finger leaves in the middle', async () => {
    layOut()
    const events = await open()
    scroll('Hours', 20 * ROW + 11)
    scroll('Minutes', 59 * ROW + 30)
    expect([chosen('Hours'), chosen('Minutes')]).toEqual(['20', '59'])
    await events.click(done())
    expect(screen.getByRole('status')).toHaveTextContent('20:59')
  })

  it('turn by one number with a notch of a mouse, slower with a touchpad', async () => {
    layOut()
    await open()
    fireEvent.wheel(wheel('Minutes'), { deltaY: 100 })
    expect(chosen('Minutes')).toBe('06')
    fireEvent.wheel(wheel('Minutes'), { deltaY: -3, deltaMode: 1 })
    expect(chosen('Minutes')).toBe('05')
    fireEvent.wheel(wheel('Minutes'), { deltaY: 30 })
    expect(chosen('Minutes')).toBe('05')
    fireEvent.wheel(wheel('Minutes'), { deltaY: 30 })
    expect(chosen('Minutes')).toBe('06')
  })

  it('do not choose the numbers a tap makes them pass', async () => {
    layOut()
    const events = await open()
    await events.click(within(wheel('Hours')).getByText('12'))
    for (const top of [10 * ROW, 11 * ROW]) {
      wheel('Hours').scrollTop = top
      fireEvent.scroll(wheel('Hours'))
      expect(chosen('Hours')).toBe('12')
    }
    wheel('Hours').scrollTop = 12 * ROW
    fireEvent.scroll(wheel('Hours'))
    // Arrived: from here on the finger decides again.
    wheel('Hours').scrollTop = 13 * ROW
    fireEvent.scroll(wheel('Hours'))
    expect(chosen('Hours')).toBe('13')
  })
})
