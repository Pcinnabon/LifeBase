import i18n from '@/i18n'
import en from '../locales/en/watchlist.json'
import ru from '../locales/ru/watchlist.json'

/** The texts of the section. They come with its pages, which are loaded on demand, so
 * the first page of the website stays light. */
export const watchlistTexts = { en, ru } as const

/** Every file that is loaded on demand and shows them calls this first. */
export function addWatchlistTexts(): void {
  if (!i18n.isInitialized) {
    i18n.on('initialized', addWatchlistTexts)
    return
  }
  for (const [language, texts] of Object.entries(watchlistTexts)) {
    i18n.addResourceBundle(language, 'watchlist', texts)
  }
}
