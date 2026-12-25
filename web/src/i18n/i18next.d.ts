// Typed translation keys: a misspelled key is a type error.
import type { resources } from './index'
// The texts of the Health section, loaded with its pages (src/health/texts.ts).
import type health from '../locales/en/health.json'
// The texts of the Planner section, loaded with its pages (src/planner/texts.ts).
import type planner from '../locales/en/planner.json'
// The design system showcase's own texts (src/showcase/), a separate namespace.
import type showcase from '../showcase/locales/en/showcase.json'
// The texts of the Watchlists section, loaded with its pages (src/watchlist/texts.ts).
import type watchlist from '../locales/en/watchlist.json'
// The texts of the Workouts section, loaded the same way (src/workouts/texts.ts).
import type workouts from '../locales/en/workouts.json'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    resources: (typeof resources)['en'] & {
      health: typeof health
      planner: typeof planner
      showcase: typeof showcase
      watchlist: typeof watchlist
      workouts: typeof workouts
    }
  }
}
