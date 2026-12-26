import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Choices, ChoiceRow } from './Choices'
import { ConfirmDialog } from './ConfirmDialog'
import { Field } from './Field'
import { Tone } from './Tone'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogTitle } from './ui/dialog'

describe('Button', () => {
  it('waits for its request: busy and impossible to press again', async () => {
    const press = vi.fn()
    render(
      <Button pending onClick={press}>
        Save
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button).toBeDisabled()
    await userEvent.click(button)
    expect(press).not.toHaveBeenCalled()
  })

  it('is not busy when it only cannot be used yet', () => {
    render(<Button disabled>Save</Button>)
    expect(screen.getByRole('button')).not.toHaveAttribute('aria-busy')
  })
})

describe('Field', () => {
  it('ties the name and the hint to the input', () => {
    render(<Field label="Name" hint="Members see it" />)
    const input = screen.getByRole('textbox', { name: 'Name' })
    expect(input).toHaveAccessibleDescription('Members see it')
    expect(input).toBeValid()
  })

  it('shows an error in place of the hint and marks the input', () => {
    render(<Field label="Name" hint="Members see it" error="Enter a name" />)
    const input = screen.getByRole('textbox', { name: 'Name' })
    expect(input).toBeInvalid()
    expect(input).toHaveAccessibleDescription('Enter a name')
    expect(screen.queryByText('Members see it')).not.toBeInTheDocument()
  })
})

describe('Choices', () => {
  function Themes() {
    const [value, setValue] = useState<'light' | 'dark'>('light')
    return (
      <Choices
        label="Theme"
        options={[
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
        value={value}
        onChange={setValue}
      />
    )
  }

  it('marks the chosen option', async () => {
    render(<Themes />)
    expect(screen.getByRole('group', { name: 'Theme' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Dark' }))
    expect(
      screen.getByRole('button', { name: 'Dark', pressed: true }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Light', pressed: false }),
    ).toBeInTheDocument()
  })

  it('fills it from the tap to the farthest corner and draws its tick', async () => {
    render(<Themes />)
    const dark = screen.getByRole('button', { name: 'Dark' })
    const light = screen.getByRole('button', { name: 'Light' })
    const tick = (option: HTMLElement) =>
      option.querySelector<SVGElement>('[data-slot=tick]')!.dataset.drawn
    expect([tick(light), tick(dark)]).toEqual(['true', 'false'])
    vi.spyOn(dark, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(100, 0, 120, 48),
    )
    fireEvent.click(dark, { detail: 1, clientX: 130, clientY: 8 })
    expect(dark.style.getPropertyValue('--x')).toBe('30px')
    expect(dark.style.getPropertyValue('--y')).toBe('8px')
    // 90 px to the right edge and 40 px to the bottom one.
    expect(dark.style.getPropertyValue('--reach')).toBe('99px')
    expect([tick(light), tick(dark)]).toEqual(['false', 'true'])
    // A tap on the chosen one does not fill it again.
    fireEvent.click(dark, { detail: 1, clientX: 200, clientY: 8 })
    expect(dark.style.getPropertyValue('--x')).toBe('30px')
  })

  it('has rows with an explanation for a list in a window', async () => {
    const select = vi.fn()
    render(
      <ChoiceRow selected={false} onSelect={select} detail="The plan waits">
        I am ill
      </ChoiceRow>,
    )
    await userEvent.click(screen.getByRole('button', { name: /I am ill/ }))
    expect(select).toHaveBeenCalledOnce()
  })
})

describe('windows', () => {
  it('take the colour of the section they were opened from', () => {
    render(
      <Tone section="workouts">
        <Dialog open>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Weight</DialogTitle>
          </DialogContent>
        </Dialog>
      </Tone>,
    )
    expect(screen.getByRole('dialog')).toHaveAttribute(
      'data-section',
      'workouts',
    )
  })

  it('ask with the answer first and the way out last', () => {
    render(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Delete the label?"
        text="It leaves every entry."
        confirm="Delete"
        pending={false}
        error={null}
        onConfirm={() => {}}
      />,
    )
    expect(
      screen.getAllByRole('button').map((button) => button.textContent),
    ).toEqual(['Delete', 'Cancel'])
  })
})
