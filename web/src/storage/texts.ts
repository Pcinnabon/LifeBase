import i18n from '@/i18n'
import en from '../locales/en/storage.json'
import ru from '../locales/ru/storage.json'

/** The texts of the section. They come with its pages, which are loaded on demand. What
 * Today shows is in its own texts, under `storage`. */
export const storageTexts = { en, ru } as const

/** Every file that is loaded on demand and shows them calls this first. */
export function addStorageTexts(): void {
  if (!i18n.isInitialized) {
    i18n.on('initialized', addStorageTexts)
    return
  }
  for (const [language, texts] of Object.entries(storageTexts)) {
    i18n.addResourceBundle(language, 'storage', texts)
  }
}
