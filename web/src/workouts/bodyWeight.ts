/** Body weights the API accepts, in kg. */
export const WEIGHT_MIN = 20
export const WEIGHT_MAX = 500

/** The typed weight in kg: undefined when empty, null when it is not a valid weight. */
export function parseWeight(text: string): number | null | undefined {
  const trimmed = text.trim()
  if (trimmed === '') {
    return undefined
  }
  const kg = Number(trimmed.replace(',', '.'))
  return Number.isFinite(kg) && kg >= WEIGHT_MIN && kg <= WEIGHT_MAX ? kg : null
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
  }).format(kg)
}

/** The weight as the form shows it: the language's decimal separator. */
export function weightInputText(kg: number, language: string): string {
  return new Intl.NumberFormat(language, {
    maximumFractionDigits: 2,
    useGrouping: false,
  }).format(kg)
}
