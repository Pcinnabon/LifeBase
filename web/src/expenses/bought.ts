import type { TFunction } from 'i18next'
import { moneyText, quantityText } from './money'

/** A product of a receipt: "Milk 1 l", or "Milk 1 l · 2 × ₸520" when there are several. */
export function boughtText(
  t: TFunction<'expenses'>,
  {
    name,
    quantity = 1,
    total_minor,
  }: { name?: string | null; quantity?: number; total_minor: number },
  currency: string,
  language: string,
): string {
  const title = name ?? t('products.unnamed')
  if (quantity === 1) return title
  const amount = t('products.amount', {
    quantity: quantityText(quantity, language),
    price: moneyText(Math.round(total_minor / quantity), currency, language),
  })
  return `${title} · ${amount}`
}
