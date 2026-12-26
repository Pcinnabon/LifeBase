import i18n from '@/i18n'
import en from '../locales/en/assistant.json'
import ru from '../locales/ru/assistant.json'

/** The texts of the steps every assistant's answer goes through. They come with the
 * sections that use them. */
export const assistantTexts = { en, ru } as const

/** Every file that is loaded on demand and shows them calls this first. */
export function addAssistantTexts(): void {
  if (!i18n.isInitialized) {
    i18n.on('initialized', addAssistantTexts)
    return
  }
  for (const [language, texts] of Object.entries(assistantTexts)) {
    i18n.addResourceBundle(language, 'assistant', texts)
  }
}
