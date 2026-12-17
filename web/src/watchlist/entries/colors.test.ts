import { describe, expect, it } from 'vitest'
import raw from '../../../../design/tokens.json'
import { LabelColor } from '@/api/generated'
import { parseTokens } from '@/design/tokens'
import { LABEL_CLASSES, ratingClasses } from './colors'

const tokens = parseTokens(raw)

describe('watchlist colours', () => {
  it('has a token colour for every label colour code of the API', () => {
    for (const theme of Object.values(tokens.themes)) {
      expect(Object.keys(theme.label).sort()).toEqual(
        Object.values(LabelColor).sort(),
      )
    }
    for (const code of Object.values(LabelColor)) {
      expect(LABEL_CLASSES[code]).toBe(
        `bg-label-${code}-container text-on-label-${code}-container`,
      )
    }
  })

  it('rounds and clamps a rating to the scale', () => {
    expect(ratingClasses(1)).toBe('bg-rating-1 text-on-rating-1')
    expect(ratingClasses(7.6)).toBe('bg-rating-8 text-on-rating-8')
    expect(ratingClasses(0)).toBe('bg-rating-1 text-on-rating-1')
    expect(ratingClasses(11)).toBe('bg-rating-10 text-on-rating-10')
  })
})
