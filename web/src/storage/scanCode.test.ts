import { describe, expect, it } from 'vitest'
import { readBars } from './scanCode'

const LEFT = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
]
/** Which of the first six digits are written the other way: that is the first digit. */
const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG']

const flip = (bars: string) =>
  bars.replace(/[01]/g, (bar) => (bar === '0' ? '1' : '0'))
const back = (bars: string) => bars.split('').toReversed().join('')

/** The bars of an EAN code as black and white. */
function barsOf(code: string): string {
  const digits = code.split('').map(Number)
  const half = code.length === 13 ? 6 : 4
  const order = code.length === 13 ? FIRST[digits.shift()!] : 'LLLL'
  const left = digits
    .slice(0, half)
    .map((digit, at) =>
      order[at] === 'L' ? LEFT[digit] : back(flip(LEFT[digit])),
    )
  const right = digits.slice(half).map((digit) => flip(LEFT[digit]))
  return `101${left.join('')}01010${right.join('')}101`
}

/** The code as a camera sees it, with white around. */
function pictureOf(code: string) {
  const bars = `${'0'.repeat(12)}${barsOf(code)}${'0'.repeat(12)}`
  const width = bars.length * 3
  const height = 60
  const data = new Uint8ClampedArray(width * height * 4)
  for (let at = 0; at < width * height; at += 1) {
    const isBlack = bars[Math.floor((at % width) / 3)] === '1'
    data.fill(isBlack ? 30 : 220, at * 4, at * 4 + 3)
    data[at * 4 + 3] = 255
  }
  return { width, height, data }
}

describe('bar codes', () => {
  it('are read in both lengths that goods carry', () => {
    expect(readBars(pictureOf('4870000000012'))).toBe('4870000000012')
    expect(readBars(pictureOf('40123455'))).toBe('40123455')
  })

  it('are not made up where there are none', () => {
    const data = new Uint8ClampedArray(200 * 60 * 4).fill(180)
    expect(readBars({ width: 200, height: 60, data })).toBeNull()
  })
})
