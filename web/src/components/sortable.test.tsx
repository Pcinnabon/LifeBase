import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, it } from 'vitest'
import { landing, moved } from './sortable'
import { SortableList } from './SortableList'

it('moves one item and leaves the others in order', () => {
  expect(moved(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
  expect(moved(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
})

it('lands a pulled row past the middle of its neighbours', () => {
  const tops = [0, 60, 120, 180]
  const heights = [60, 60, 60, 60]
  expect(landing(tops, heights, 1, 0)).toBe(1)
  expect(landing(tops, heights, 1, 25)).toBe(1)
  expect(landing(tops, heights, 1, 35)).toBe(2)
  expect(landing(tops, heights, 1, 400)).toBe(3)
  expect(landing(tops, heights, 1, -35)).toBe(0)
  expect(landing(tops, heights, 3, -95)).toBe(1)
})

function Demo() {
  const [items, setItems] = useState(['Strength', 'Balance', 'Stretching'])
  return (
    <SortableList
      items={items}
      itemKey={(item) => item}
      name={(item) => item}
      onMove={(from, to) => setItems(moved(items, from, to))}
    >
      {(item) => <b>{item}</b>}
    </SortableList>
  )
}

it('moves a row with its arrows, keeps the focus and says the new place', async () => {
  const events = userEvent.setup()
  render(<Demo />)
  const order = () =>
    screen.getAllByRole('listitem').map((row) => row.textContent)
  expect(
    screen.getByRole('button', { name: 'Move up · Strength' }),
  ).toBeDisabled()
  await events.click(
    screen.getByRole('button', { name: 'Move up · Stretching' }),
  )
  expect(order()).toEqual(['Strength', 'Stretching', 'Balance'])
  expect(
    screen.getByRole('button', { name: 'Move up · Stretching' }),
  ).toHaveFocus()
  expect(screen.getByRole('status')).toHaveTextContent('Stretching: 2 of 3')
  // At the end of the list its arrow is off, so the other one takes the focus.
  await events.keyboard('{Enter}')
  expect(order()).toEqual(['Stretching', 'Strength', 'Balance'])
  expect(
    screen.getByRole('button', { name: 'Move down · Stretching' }),
  ).toHaveFocus()
})
