import { describe, expect, it } from 'vitest'
import { ErrorCode } from '../api/generated'
import { baseKeys, leaves, type Tree } from '../test/translationKeys'
import { assistantTexts } from '../assistant/texts'
import { expensesTexts } from '../expenses/texts'
import { storageTexts } from '../storage/texts'
import { personalTexts } from '../personal/texts'
import { healthTexts } from '../health/texts'
import { watchlistTexts } from '../watchlist/texts'
import { workoutsTexts } from '../workouts/texts'
import { resources } from '.'

// The texts of a section are loaded with its pages.
const all = {
  en: {
    ...resources.en,
    assistant: assistantTexts.en,
    expenses: expensesTexts.en,
    storage: storageTexts.en,
    personal: personalTexts.en,
    health: healthTexts.en,
    watchlist: watchlistTexts.en,
    workouts: workoutsTexts.en,
  },
  ru: {
    ...resources.ru,
    assistant: assistantTexts.ru,
    expenses: expensesTexts.ru,
    storage: storageTexts.ru,
    personal: personalTexts.ru,
    health: healthTexts.ru,
    watchlist: watchlistTexts.ru,
    workouts: workoutsTexts.ru,
  },
}
const languages = Object.entries(all).map(
  ([language, bundles]) => [language, leaves(bundles as Tree)] as const,
)

describe('translation files', () => {
  it('have the same keys in every language', () => {
    const [[, reference], ...others] = languages
    for (const [language, keys] of others) {
      expect(baseKeys(keys), language).toEqual(baseKeys(reference))
    }
  })

  it('have no empty texts', () => {
    for (const [language, keys] of languages) {
      for (const [key, text] of keys) {
        expect(text.trim(), `${language}: ${key}`).not.toBe('')
      }
    }
  })

  it('translate every error code the API can return', () => {
    for (const [language, keys] of languages) {
      for (const code of Object.values(ErrorCode)) {
        expect(
          keys.has(`translation.errors.${code}`),
          `${language}: translation.errors.${code}`,
        ).toBe(true)
      }
    }
  })
})
