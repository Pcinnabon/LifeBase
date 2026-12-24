/**
 * The showcase's languages: the website's own translations (so real components show
 * their real texts, those of Watchlists included) plus the showcase's texts and demo data in the `showcase`
 * namespace (src/showcase/locales/<language>/showcase.json).
 */
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { resources as appResources } from '@/i18n'
import { detectBrowserLocale, SUPPORTED_LOCALES } from '@/i18n/locale'
import watchlistEn from '../locales/en/watchlist.json'
import watchlistRu from '../locales/ru/watchlist.json'
import en from './locales/en/showcase.json'
import ru from './locales/ru/showcase.json'

export const showcaseResources = {
  en: { showcase: en },
  ru: { showcase: ru },
} as const

export async function initShowcaseI18n(
  preferred: readonly string[] = navigator.languages,
): Promise<void> {
  i18n.on('languageChanged', (language) => {
    document.documentElement.lang = language
  })
  await i18n.use(initReactI18next).init({
    resources: {
      en: {
        ...appResources.en,
        ...showcaseResources.en,
        watchlist: watchlistEn,
      },
      ru: {
        ...appResources.ru,
        ...showcaseResources.ru,
        watchlist: watchlistRu,
      },
    },
    lng: detectBrowserLocale(preferred, 'en'),
    fallbackLng: 'en',
    supportedLngs: SUPPORTED_LOCALES,
    interpolation: { escapeValue: false },
    returnNull: false,
  })
}
