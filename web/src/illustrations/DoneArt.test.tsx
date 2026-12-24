import { render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { DoneArt } from './DoneArt'

const root = document.documentElement

afterEach(() => root.style.removeProperty('--motion-scale'))

it('waves the flag only when motion is wanted', () => {
  root.style.setProperty('--motion-scale', '1')
  const wave = render(<DoneArt />).container.querySelectorAll('animate')
  expect(wave).toHaveLength(2)
  // The last shape is the first one, so the wave has no seam.
  const shapes = wave[0].getAttribute('values')?.split(';') ?? []
  expect(shapes).toHaveLength(17)
  expect(shapes.at(-1)).toBe(shapes[0])

  root.style.setProperty('--motion-scale', '0')
  const still = render(<DoneArt />).container
  expect(still.querySelector('animate')).toBeNull()
})
