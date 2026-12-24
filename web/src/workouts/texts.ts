import i18n from '@/i18n'
import en from '../locales/en/workouts.json'
import ru from '../locales/ru/workouts.json'

/** The texts of the section. They come with its pages, which are loaded on demand, so
 * the first page of the website stays light. */
export const workoutsTexts = { en, ru } as const

/** Every file that is loaded on demand and shows them calls this first. */
export function addWorkoutsTexts(): void {
  if (!i18n.isInitialized) {
    i18n.on('initialized', addWorkoutsTexts)
    return
  }
  for (const [language, texts] of Object.entries(workoutsTexts)) {
    i18n.addResourceBundle(language, 'workouts', texts)
  }
}
