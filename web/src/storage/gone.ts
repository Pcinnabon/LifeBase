import type { TFunction } from 'i18next'
import type { StockItemResponse } from '@/api/generated'

/** Where an item is once it has run out: it leaves the page it was on. */
export function goneText(
  { low, by_order: byOrder, order }: StockItemResponse,
  t: TFunction<'storage'>,
): string {
  if (!low) return t('sheet.goneOnly')
  if (!byOrder) return t('sheet.goneToBuy')
  return t(order ? 'sheet.goneOnWay' : 'sheet.goneToOrder')
}
