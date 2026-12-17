// Typed translation keys: a misspelled key is a type error.
import type en from '../locales/en/translation.json'
// The design system showcase's own texts (src/showcase/), a separate namespace.
import type showcase from '../showcase/locales/en/showcase.json'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    resources: { translation: typeof en; showcase: typeof showcase }
  }
}
