import { useTranslation } from 'react-i18next'
import type { BodyWeightStats } from '@/api/generated'
import { agoText, sentence } from '@/workouts/format'
import { kgNumber } from './weight'

/** The weight before today's, to compare with: "Yesterday · 72.4 kg". */
export function useLastWeight(
  stats: BodyWeightStats | undefined,
): string | undefined {
  const { t, i18n } = useTranslation()
  const { language } = i18n
  if (!stats?.latest) return undefined
  const { date, weight_kg: kg } = stats.latest
  return `${sentence(agoText(date, stats.last, language), language)} · ${t(
    'weight.kg',
    { weight: kgNumber(kg, language) },
  )}`
}
