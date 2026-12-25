import i18n from '@/i18n'
import en from '../locales/en/expenses.json'
import ru from '../locales/ru/expenses.json'

/** The texts of the section. They come with its pages, which are loaded on demand. What
 * Today shows is in its own texts, under `expenses`. */
export const expensesTexts = { en, ru } as const

/** Every file that is loaded on demand and shows them calls this first. */
export function addExpensesTexts(): void {
  if (!i18n.isInitialized) {
    i18n.on('initialized', addExpensesTexts)
    return
  }
  for (const [language, texts] of Object.entries(expensesTexts)) {
    i18n.addResourceBundle(language, 'expenses', texts)
  }
}
