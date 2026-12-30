import { expect, it } from 'vitest'
import { lanesOf } from './lanes'

const text = (...spans: [number, number][]) =>
  lanesOf(spans).map(({ lane, of }) => `${lane + 1}/${of}`)

it('gives the whole width to what stands alone', () => {
  expect(text([540, 600], [600, 660])).toEqual(['1/1', '1/1'])
  expect(text()).toEqual([])
})

it('puts what overlaps side by side, whatever the order', () => {
  expect(text([540, 600], [570, 630])).toEqual(['1/2', '2/2'])
  expect(text([570, 630], [540, 600])).toEqual(['2/2', '1/2'])
  expect(text([540, 600], [540, 600], [540, 600])).toEqual([
    '1/3',
    '2/3',
    '3/3',
  ])
})

it('uses a column again once it is free', () => {
  // A long one, and two short ones after each other beside it.
  expect(text([540, 720], [540, 600], [600, 660], [720, 780])).toEqual([
    '1/2',
    '2/2',
    '2/2',
    '1/1',
  ])
})
