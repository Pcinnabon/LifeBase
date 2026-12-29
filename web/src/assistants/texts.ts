import i18n from '@/i18n'
import en from '../locales/en/assistants.json'
import ru from '../locales/ru/assistants.json'

/** The texts about connected assistants, loaded with the pages that show them. */
export const assistantsTexts = { en, ru } as const

/** Every file that is loaded on demand and shows them calls this first. */
export function addAssistantsTexts(): void {
  if (!i18n.isInitialized) {
    i18n.on('initialized', addAssistantsTexts)
    return
  }
  for (const [language, texts] of Object.entries(assistantsTexts)) {
    i18n.addResourceBundle(language, 'assistants', texts)
  }
}
