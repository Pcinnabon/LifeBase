import { useTranslation } from 'react-i18next'
import type { DefaultNames } from './draft'

/** The default names of new phases, day types and variants in the member's language. */
export function useDefaultNames(): DefaultNames {
  const { t } = useTranslation()
  return {
    phase: (number) => t('workouts.editor.phaseNumber', { number }),
    dayType: (number) =>
      t('workouts.editor.dayTypeLetter', {
        letter: String.fromCharCode(64 + number),
      }),
    variant: (number) => t('workouts.editor.variantNumber', { number }),
  }
}
