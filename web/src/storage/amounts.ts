import type { TFunction } from 'i18next'
import type { StockItemResponse, StockUnit } from '@/api/generated'

/** Amounts come from the API as whole numbers: pieces, grams or millilitres. */
const MAX_AMOUNT = 1_000_000

type Words = TFunction<'storage'>

const isBig = (unit: StockUnit): unit is 'g' | 'ml' => unit !== 'pcs'

/** "900 ml", "1.5 kg", "3 pcs". */
export function amountText(
  amount: number,
  unit: StockUnit,
  t: Words,
  language: string,
): string {
  if (!isBig(unit)) return t('unit.pcs', { count: amount })
  const big = Math.abs(amount) >= 1000
  const number = new Intl.NumberFormat(language, {
    maximumFractionDigits: 2,
  }).format(big ? amount / 1000 : amount)
  return `${number} ${big ? t(`unit.big.${unit}`) : t(`unit.names.${unit}`)}`
}

/** What is left of an item, in words. */
export function leftText(
  { unit, amount, level }: Pick<StockItemResponse, 'unit' | 'amount' | 'level'>,
  t: Words,
  language: string,
): string {
  if (unit === null) return t(`level.${level ?? 'unknown'}`)
  return amount ? amountText(amount, unit, t, language) : t('level.none')
}

/** "8 of 450 ml", with what is left of an open one; null when it says nothing new. */
export function packagesText(
  {
    unit,
    amount,
    packages,
  }: Pick<StockItemResponse, 'unit' | 'amount' | 'packages'>,
  t: Words,
  language: string,
): string | null {
  if (!unit || !packages) return null
  const { count, size } = packages
  const rest = (amount ?? 0) - count * size
  const whole = t('pack.left', {
    count,
    size: amountText(size, unit, t, language),
  })
  return rest > 0
    ? t('pack.leftAndOpen', {
        whole,
        rest: amountText(rest, unit, t, language),
      })
    : whole
}

/** The size a round number of packages is told by: 6 l of milk are 12 cartons of 500 ml.
 * Null for pieces and for what does not fall into whole packages. */
export function packOf(
  { unit, pack }: Pick<StockItemResponse, 'unit' | 'pack'>,
  ...amounts: (number | null)[]
): number | null {
  if (!unit || !isBig(unit) || !pack) return null
  return amounts.every((amount) => (amount ?? 0) % pack === 0) ? pack : null
}

/** "When 4 pcs are left, buy up to 12 pcs of 500 ml each": what the two numbers mean. */
export function rangeText(
  {
    minimum,
    enough,
    unit,
    pack,
    byOrder,
  }: {
    minimum: number | null
    enough: number | null
    unit: StockUnit
    /** Packages are counted, not poured together. */
    pack: number | null
    byOrder: boolean
  },
  t: Words,
  language: string,
): string {
  const text = (amount: number, sized: boolean) => {
    if (!pack) return amountText(amount, unit, t, language)
    const count = amount / pack
    return sized
      ? t('pack.left', { count, size: amountText(pack, unit, t, language) })
      : t('unit.pcs', { count })
  }
  const way = byOrder ? 'order' : 'shop'
  const least = minimum ? text(minimum, !enough) : ''
  if (enough) {
    const most = text(enough, true)
    return minimum
      ? t(`buy.${way}.both`, { least, most })
      : t(`buy.${way}.most`, { most })
  }
  return minimum ? t(`buy.${way}.least`, { least }) : t(`buy.${way}.none`)
}

/** The typed amount in the unit of the item: "900", "1.5 kg", "0,9". A fraction without a
 * word is kilograms or litres. Null when it is not an amount. */
export function parseAmount(
  text: string,
  unit: StockUnit,
  t: Words,
): number | null {
  const found = /^(\d+(?:[.,]\d+)?)\s*([^\d\s.,]*)\.?$/.exec(text.trim())
  if (!found) return null
  const value = Number(found[1].replace(',', '.'))
  const word = found[2].toLowerCase()
  let times = 1
  if (isBig(unit)) {
    const bigs = [t(`unit.big.${unit}`), unit === 'g' ? 'kg' : 'l']
    const smalls: string[] = [t(`unit.names.${unit}`), unit]
    if (bigs.includes(word)) times = 1000
    else if (word && !smalls.includes(word)) return null
    else if (!word && !Number.isInteger(value)) times = 1000
  } else if ((word && word !== t('unit.names.pcs')) || !Number.isInteger(value))
    return null
  const amount = Math.round(value * times)
  return amount <= MAX_AMOUNT ? amount : null
}
