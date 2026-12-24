import { describe, expect, it } from 'vitest'
import raw from '../../../../design/tokens.json'
import { LabelColor } from '@/api/generated'
import { parseTokens } from '@/design/tokens'
import { LABEL_CLASSES, scoreStyle } from './colors'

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
    const fill = (rating: number) =>
      Object.entries(scoreStyle(rating)).find(([name]) => name === '--score')
    expect(fill(1)).toEqual(['--score', 'var(--rating-1)'])
    expect(fill(7.6)).toEqual(['--score', 'var(--rating-8)'])
    expect(fill(0)).toEqual(['--score', 'var(--rating-1)'])
    expect(fill(11)).toEqual(['--score', 'var(--rating-10)'])
  })
})
