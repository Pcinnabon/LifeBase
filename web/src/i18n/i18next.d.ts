// Typed translation keys: a misspelled key is a type error.
import type { resources } from './index'
// The texts of an assistant's steps, loaded with the sections that use them.
import type assistant from '../locales/en/assistant.json'
// The texts about connected assistants (src/assistants/texts.ts).
import type assistants from '../locales/en/assistants.json'
// The texts of the Expenses section, loaded with its pages (src/expenses/texts.ts).
import type expenses from '../locales/en/expenses.json'
// The texts of the Health section, loaded with its pages (src/health/texts.ts).
import type health from '../locales/en/health.json'
// The design system showcase's own texts (src/showcase/), a separate namespace.
import type showcase from '../showcase/locales/en/showcase.json'
// The texts of the Personal section, loaded with its pages (src/personal/texts.ts).
import type personal from '../locales/en/personal.json'
// The texts of the Storage section, loaded with its pages (src/storage/texts.ts).
import type storage from '../locales/en/storage.json'
// The texts of the Watchlists section, loaded with its pages (src/watchlist/texts.ts).
import type watchlist from '../locales/en/watchlist.json'
// The texts of the Workouts section, loaded the same way (src/workouts/texts.ts).
import type workouts from '../locales/en/workouts.json'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    resources: (typeof resources)['en'] & {
      assistant: typeof assistant
      assistants: typeof assistants
      expenses: typeof expenses
      health: typeof health
      showcase: typeof showcase
      personal: typeof personal
      storage: typeof storage
      watchlist: typeof watchlist
      workouts: typeof workouts
    }
  }
}
