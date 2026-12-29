import type { StockOnOrder } from '@/api/generated'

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

/** The way of an order. What has come leaves the page for the archive. */
export const STAGES = ['to_order', 'ordered', 'ready', 'received'] as const

/** What is on its way needs nothing any more. */
export const isOrdered = (order: StockOnOrder | null) =>
  order !== null && order.state !== 'to_order'
