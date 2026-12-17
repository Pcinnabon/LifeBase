import { describe, expect, it } from 'vitest'
import { baseKeys, leaves, type Tree } from '../test/translationKeys'
import { showcaseResources } from './i18n'

const languages = Object.entries(showcaseResources).map(
  ([language, { showcase }]) => [language, leaves(showcase as Tree)] as const,
)

describe('showcase translation files', () => {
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
})
