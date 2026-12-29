import type { StockUnit } from '@/api/generated'

export const NAME_MAX = 100

/** How a thing is counted. */
export type How = StockUnit | 'level'
export const HOWS: readonly How[] = ['pcs', 'g', 'ml', 'level']
export const ORDER_URL_MAX = 2000
export const ORDER_NOTE_MAX = 500
/** The name of a category. */
export const CATEGORY_NAME_MAX = 50
