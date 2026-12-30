import i18n from '@/i18n'
import en from '../locales/en/personal.json'
import ru from '../locales/ru/personal.json'

/** The texts of the section. They come with its pages, which are loaded on demand. What
 * Today shows is in its own texts, under `personal`. */
export const personalTexts = { en, ru } as const

/** Every file that is loaded on demand and shows them calls this first. */
export function addPersonalTexts(): void {
  if (!i18n.isInitialized) {
    i18n.on('initialized', addPersonalTexts)
    return
  }
  for (const [language, texts] of Object.entries(personalTexts)) {
    i18n.addResourceBundle(language, 'personal', texts)
  }
}
