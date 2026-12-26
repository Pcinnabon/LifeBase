import type { StockUnit } from '@/api/generated'

export const NAME_MAX = 100

/** How a thing is counted. */
export type How = StockUnit | 'level'
export const HOWS: readonly How[] = ['pcs', 'g', 'ml', 'level']
