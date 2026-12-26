import { useTranslation } from 'react-i18next'
import type { RecipeResponse } from '@/api/generated'

/** What matters when a dish is chosen: the time, what is missing, what it saves. */
export function useRecipeText() {
  const { t } = useTranslation('storage')
  return ({ minutes, missing, soon }: RecipeResponse): string =>
    [
      minutes ? t('menu.minutes', { count: minutes }) : null,
      [
        missing > 0
          ? t('recipes.missing', { count: missing })
          : t('recipes.allHere'),
        soon > 0 ? t('recipes.soon') : null,
      ]
        .filter(Boolean)
        .join(', '),
    ]
      .filter(Boolean)
      .join(' · ')
}

/** The steps of a recipe: a line each. An assistant may have numbered them itself. */
export const stepsOf = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.replace(/^\s*(?:\d{1,2}[.)]|[-*•])\s+/, '').trim())
    .filter(Boolean)
