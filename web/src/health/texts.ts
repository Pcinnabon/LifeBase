import i18n from '@/i18n'
import en from '../locales/en/health.json'
import ru from '../locales/ru/health.json'

/** The texts of the section. They come with its pages, which are loaded on demand. What
 * Today shows too (the entry of a weight) is in the common texts, under `weight`. */
export const healthTexts = { en, ru } as const

/** Every file that is loaded on demand and shows them calls this first. */
export function addHealthTexts(): void {
  if (!i18n.isInitialized) {
    i18n.on('initialized', addHealthTexts)
    return
  }
  for (const [language, texts] of Object.entries(healthTexts)) {
    i18n.addResourceBundle(language, 'health', texts)
  }
}
