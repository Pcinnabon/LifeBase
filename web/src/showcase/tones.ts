/** The brand and every section, each switching the tone for what is inside. */
export const TONES = [
  { key: 'brand', section: undefined },
  { key: 'watchlist', section: 'watchlist' },
  { key: 'workouts', section: 'workouts' },
  { key: 'health', section: 'health' },
  { key: 'expenses', section: 'expenses' },
  { key: 'storage', section: 'storage' },
  { key: 'personal', section: 'personal' },
] as const

export type ToneKey = (typeof TONES)[number]['key']
