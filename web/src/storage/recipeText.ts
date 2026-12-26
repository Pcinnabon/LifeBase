import { useTranslation } from 'react-i18next'
import type { RecipeResponse } from '@/api/generated'

/** What matters when a dish is chosen: the time, what is missing, what it saves. */
export function useRecipeText() {
  const { t } = useTranslation('storage')
  return ({ minutes, missing, soon }: RecipeResponse): string =>
    [
      minutes ? t('menu.minutes', { count: minutes }) : null,
      missing > 0
        ? t('recipes.missing', { count: missing })
        : t('recipes.allHere'),
      soon > 0 ? t('recipes.soon') : null,
    ]
      .filter(Boolean)
      .join(' · ')
}
