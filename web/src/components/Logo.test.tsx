import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Logo } from './Logo'

describe('F4 / W3 / S2', () => {
  it.each([16, 20, 24, 25, 32, 64])(
    'uses the approved master at %i px',
    (size) => {
      const { container } = render(<Logo size={size} />)
      const [frame, letters] = container.querySelectorAll('path')
      const small = size <= 24
      expect(frame).toHaveAttribute('stroke-width', small ? '2.6' : '2.2')
      expect(frame).toHaveAttribute('stroke', '#6FB024')
      expect(letters).toHaveAttribute(
        'transform',
        small
          ? 'translate(5.48 6.97) scale(0.54)'
          : 'translate(5.96 7.46) scale(0.5)',
      )
      expect(letters).toHaveAttribute(
        'd',
        'M5 3.5V20h11a4.25 4.25 0 0 0 0-8.5h-5V3.5h4a4 4 0 0 1 0 8',
      )
      expect(
        Number(letters.getAttribute('stroke-width')) * (small ? 0.54 : 0.5),
      ).toBeCloseTo(small ? 2.4 : 1.7)
      expect(frame).toHaveAttribute(
        'd',
        small
          ? 'M13.1 1.59A19.2 19.2 0 0 1 22.7 18.22A2.2 2.2 0 0 1 21.6 20.13A19.2 19.2 0 0 1 2.4 20.13A2.2 2.2 0 0 1 1.3 18.22A19.2 19.2 0 0 1 10.9 1.59A2.2 2.2 0 0 1 13.1 1.59z'
          : 'M12.85 1.93A18.9 18.9 0 0 1 22.3 18.3A1.7 1.7 0 0 1 21.45 19.77A18.9 18.9 0 0 1 2.55 19.77A1.7 1.7 0 0 1 1.7 18.3A18.9 18.9 0 0 1 11.15 1.93A1.7 1.7 0 0 1 12.85 1.93z',
      )
    },
  )
  it('uses one inherited colour in monochrome', () => {
    const { container } = render(<Logo size={32} monochrome />)
    expect(
      container.querySelectorAll('path[stroke="currentColor"]'),
    ).toHaveLength(2)
  })
})
