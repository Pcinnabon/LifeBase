/**
 * Translations: UI strings live in src/locales/<language>/translation.json, never in
 * components. Before sign-in the browser's language is used; after sign-in the
 * profile's language (see LocaleSync).
 */
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import arrivalen from '../locales/en/arrival.json'
import arrivalru from '../locales/ru/arrival.json'
import memberen from '../locales/en/member.json'
import memberru from '../locales/ru/member.json'
import remindersen from '../locales/en/reminders.json'
import remindersru from '../locales/ru/reminders.json'
import planneren from '../locales/en/planner.json'
import plannerru from '../locales/ru/planner.json'
import todayen from '../locales/en/today.json'
import todayru from '../locales/ru/today.json'
import en from '../locales/en/translation.json'
import ru from '../locales/ru/translation.json'
import {
  configuredDefaultLocale,
  detectBrowserLocale,
  SUPPORTED_LOCALES,
} from './locale'

export const resources = {
  en: {
    translation: en,
    arrival: arrivalen,
    member: memberen,
    reminders: remindersen,
    planner: planneren,
    today: todayen,
  },
  ru: {
    translation: ru,
    arrival: arrivalru,
    member: memberru,
    reminders: remindersru,
    planner: plannerru,
    today: todayru,
  },
} as const

export const defaultLocale = configuredDefaultLocale(
  import.meta.env.VITE_DEFAULT_LOCALE,
)

/** Keeps <html lang> in step with the language (screen readers, hyphenation). */
function setDocumentLanguage(language: string): void {
  document.documentElement.lang = language
}

export async function initI18n(
  preferred: readonly string[] = navigator.languages,
): Promise<typeof i18n> {
  i18n.on('languageChanged', setDocumentLanguage)
  await i18n.use(initReactI18next).init({
    resources,
    lng: detectBrowserLocale(preferred, defaultLocale),
    fallbackLng: defaultLocale,
    supportedLngs: SUPPORTED_LOCALES,
    // React already escapes output.
    interpolation: { escapeValue: false },
    returnNull: false,
  })
  return i18n
}

export default i18n
