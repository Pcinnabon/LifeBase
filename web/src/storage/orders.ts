import type { TFunction } from 'i18next'
import type { StockOnOrder } from '@/api/generated'
import { pastDayText } from '@/workouts/format'

/** The address of a shop as people type or paste it; null when it is not one. */
export function linkOf(text: string): string | null {
  const typed = text.trim()
  if (!typed || /\s/.test(typed)) return null
  const full = /^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : `https://${typed}`
  if (!URL.canParse(full)) return null
  const { protocol, hostname } = new URL(full)
  return /^https?:$/.test(protocol) && hostname.includes('.') ? full : null
}

/** "shop.example" of its address. */
export const hostOf = (url: string | null): string | null =>
  url && URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : null

/** "On the way, expected January 3". */
export function onOrderText(
  { state, due_on: due }: StockOnOrder,
  today: string,
  t: TFunction<'storage'>,
  language: string,
): string {
  if (state === 'to_order') return t('orders.wanted')
  if (!due) return t('orders.state.ordered')
  return t(due < today ? 'orders.lateItem' : 'orders.dueItem', {
    day: pastDayText(due, today, language),
  })
}
