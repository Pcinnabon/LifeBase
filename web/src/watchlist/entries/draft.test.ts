import { describe, expect, it } from 'vitest'
import { demoTitle } from '@/test/fakeTitles'
import {
  changesOf,
  draftOf,
  isEpisodic,
  isNumberWrong,
  localToday,
} from './draft'

describe('the draft of a title', () => {
  it('sends only what changed and never a TMDB year', () => {
    const entry = demoTitle('list', 'Demo', {
      tmdb_id: 1,
      year: 2000,
      note: 'old',
    })
    const draft = { ...draftOf(entry), year: '1990', note: '  ', title: ' ' }
    expect(changesOf(entry, draft)).toEqual({ note: null })
    expect(changesOf(entry, draftOf(entry))).toEqual({})
  })

  it('offers seasons for series and anime shows, not anime films', () => {
    expect(isEpisodic('series', null)).toBe(true)
    expect(isEpisodic('anime', 'tv')).toBe(true)
    expect(isEpisodic('anime', null)).toBe(true)
    expect(isEpisodic('anime', 'movie')).toBe(false)
    expect(isEpisodic('movie', null)).toBe(false)
  })

  it('knows a wrong number from an empty field', () => {
    expect(isNumberWrong('', 1, 10)).toBe(false)
    expect(isNumberWrong('10', 1, 10)).toBe(false)
    for (const wrong of ['0', '11', '1.5', '2a']) {
      expect(isNumberWrong(wrong, 1, 10), wrong).toBe(true)
    }
  })

  it('writes the local date with zero padding', () => {
    expect(localToday(new Date(2026, 0, 5, 12))).toBe('2026-01-05')
  })
})
