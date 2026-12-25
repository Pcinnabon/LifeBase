import i18n from '@/i18n'
import en from '../locales/en/planner.json'
import ru from '../locales/ru/planner.json'

/** The texts of the section. They come with its pages, which are loaded on demand. */
export const plannerTexts = { en, ru } as const

/** Every file that is loaded on demand and shows them calls this first. */
export function addPlannerTexts(): void {
  if (!i18n.isInitialized) {
    i18n.on('initialized', addPlannerTexts)
    return
  }
  for (const [language, texts] of Object.entries(plannerTexts)) {
    i18n.addResourceBundle(language, 'planner', texts)
  }
}
