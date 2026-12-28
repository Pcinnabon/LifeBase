import type { TFunction } from 'i18next'
import { useGetShoppingList, type ShoppingLineResponse } from '@/api/generated'
import { pastDayText } from '@/workouts/format'
import { amountText, packOf } from './amounts'
import { useCategories } from './categories'
import { rowKey, useTicks } from './ticks'

type Words = TFunction<'storage'>

/** The shopping list, with the ticks that are still on their way. */
export function useShoppingList() {
  const list = useGetShoppingList()
  const ticks = useTicks()
  const items = list.data?.items.map((line) => ({
    ...line,
    checked: ticks[rowKey(line)]?.checked ?? line.checked,
  }))
  return { list, items, today: list.data?.today ?? '' }
}

/** A list this long needs no parts. */
const SHORT = 6

export interface Shelf {
  /** Null when the list is not parted. */
  name: string | null
  lines: ShoppingLineResponse[]
}

/** A long list goes the way a shop does: shelf by shelf. */
export function useShelves(other: string) {
  const { categories, of } = useCategories()
  return (lines: ShoppingLineResponse[]): Shelf[] => {
    if (lines.length <= SHORT)
      return lines.length ? [{ name: null, lines }] : []
    const shelves = [
      ...categories.map(({ id, name }) => ({
        name,
        lines: lines.filter((line) => line.category_id === id),
      })),
      { name: other, lines: lines.filter((line) => !of(line.category_id)) },
    ].filter((shelf) => shelf.lines.length > 0)
    return shelves.length > 1 ? shelves : [{ name: null, lines }]
  }
}

export interface ToBuy {
  amount: string
  each: string | null
}

/** How much to buy: eight, of 500 ml each. */
export function toBuyText(
  {
    unit,
    amount,
    pack,
  }: Pick<ShoppingLineResponse, 'unit' | 'amount' | 'pack'>,
  t: Words,
  language: string,
): ToBuy | null {
  if (!unit || !amount) return null
  const size = packOf({ unit, pack }, amount)
  const packs = size ? amount / size : 1
  return size && packs > 1
    ? {
        amount: t('unit.pcs', { count: packs }),
        each: t('shopping.each', { size: amountText(size, unit, t, language) }),
      }
    : { amount: amountText(amount, unit, t, language), each: null }
}

/** Why a thing that runs out is here: "4 of 12 pcs left". */
function lowText(
  { unit, left, enough, guessed, pack }: ShoppingLineResponse,
  t: Words,
  language: string,
): string {
  if (!unit || left === null) return t('shopping.reason.low')
  if (left === 0) return t(guessed ? 'sheet.lastsOut' : 'shopping.reason.gone')
  // An open carton is a part of one.
  const size = packOf({ unit, pack }, enough)
  const part = new Intl.NumberFormat(language, { maximumFractionDigits: 1 })
  const some = enough
    ? size
      ? t('shopping.of', {
          left: part.format(left / size),
          enough: t('unit.pcs', { count: enough / size }),
        })
      : t('shopping.of', {
          left: amountText(left, unit, t, language),
          enough: amountText(enough, unit, t, language),
        })
    : amountText(left, unit, t, language)
  return t(guessed ? 'shopping.reason.leftGuess' : 'shopping.reason.left', {
    amount: some,
  })
}

/** Why a row is in the list. */
export function reasonText(
  line: ShoppingLineResponse,
  today: string,
  t: Words,
  language: string,
): string {
  if (line.reason === 'low') return lowText(line, t, language)
  return line.reason === 'meal' && line.meal && line.need_by
    ? t('shopping.reason.meal', {
        meal: line.meal,
        day: pastDayText(line.need_by, today, language),
      })
    : t('shopping.reason.manual')
}
