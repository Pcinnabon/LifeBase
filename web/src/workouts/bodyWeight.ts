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
