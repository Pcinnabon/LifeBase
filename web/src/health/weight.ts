import {
  useGetBodyWeightStats,
  usePutBodyWeight,
  type BodyWeightStats,
} from '@/api/generated'
import { useRefresh } from '@/api/refresh'
import { useCurrentUser } from '@/auth/session'
import { showToast } from '@/components/toastStore'
import { useOnline } from '@/pwa/online'
import { useTranslation } from 'react-i18next'

/** Body weights the API accepts, in kg. */
export const WEIGHT_MIN = 20
export const WEIGHT_MAX = 500

/** The typed weight in kg, or null when it is not one. */
export function parseWeight(text: string): number | null {
  const kg = Number(text.trim().replace(',', '.') || NaN)
  return kg >= WEIGHT_MIN && kg <= WEIGHT_MAX ? kg : null
}

/** A weight in the language, for example "79.5" or "79,5": up to 0.01 kg. */
export function kgNumber(kg: number, language: string): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(
    kg,
  )
}

/** A change with its sign, for example "+0.4" or "−1.2"; zero has none. */
export function signedKgNumber(kg: number, language: string): string {
  return new Intl.NumberFormat(language, {
    maximumFractionDigits: 2,
    signDisplay: 'exceptZero',
  })
    .format(kg)
    .replace('-', '−')
}

/** What Today and the question before a workout read. */
export const RECENT = { period: 'month' } as const

/** Today's weight is not recorded yet, whatever was recorded before. */
export function isDue({ latest, last }: BodyWeightStats): boolean {
  return latest?.date !== last
}

/** Whether to ask for the weight before a workout: Health is on, today has no weight and
 * there is a network to save one. While that is not known, nobody is held up. */
export function useWeightDue(): boolean {
  const enabled = useCurrentUser().enabled_sections.includes('health')
  const online = useOnline()
  const { data } = useGetBodyWeightStats(RECENT, { query: { enabled } })
  return enabled && online && !!data && isDue(data)
}

/** Refetches the weights, their summary and the goal after a change. The profile comes
 * with them: the first record turns the section on in the backend. */
export function useRefreshWeights() {
  return useRefresh([
    '/api/v1/body-weights',
    '/api/v1/stats/body-weight',
    '/api/v1/reminders',
    // What the section wants done is an item of the plan of the day.
    '/api/v1/plan',
    '/api/v1/auth/me',
  ])
}

/** Saves a weight and says so; it stays pending until the pages show it. */
export function useSaveWeight(onSaved?: () => void) {
  const { t } = useTranslation()
  const on = useCurrentUser().enabled_sections.includes('health')
  const refresh = useRefreshWeights()
  return usePutBodyWeight({
    mutation: {
      onSuccess: () => {
        onSaved?.()
        showToast({
          text: t(on ? 'weight.saved' : 'weight.turnedOn'),
          section: 'health',
        })
        return refresh()
      },
    },
  })
}
