import type { CartLine, ShoppingLineResponse, StockUnit } from '@/api/generated'

/** How much of a thing was bought. Without an amount nobody has said it yet. */
export interface Bought {
  amount: number | null
  pack: number | null
  expiresOn: string | null
}

/** Words of the list as a thing to keep from now on. */
export interface NewThing {
  unit: StockUnit | null
  amount: number | null
  pack: number | null
  categoryId: string | null
  shelfDays: number | null
}

/** What the list knows; the member corrects it. Nothing is guessed: a gram of cheese is
 * never true. */
export const planned = ({
  unit,
  amount,
  pack,
}: ShoppingLineResponse): Bought => ({
  amount: unit ? amount || null : null,
  pack: unit && unit !== 'pcs' ? pack : null,
  expiresOn: null,
})

/** The size of a round number of packages, or as much as one step of a weight. */
const STEP = 100

/** How much one tap adds or takes. */
export const stepOf = (unit: StockUnit, { amount, pack }: Bought): number =>
  unit === 'pcs' ? 1 : pack && (amount ?? 0) % pack === 0 ? pack : STEP

/** A line of the cart as the server takes it; null while its amount is not known. Words
 * are only crossed out, unless they are to be kept. */
export function toCartLine(
  { item_id, row_id, name, unit }: ShoppingLineResponse,
  bought: Bought,
  thing: NewThing | undefined,
): CartLine | null {
  if (!item_id) {
    if (!thing) return { row_id }
    return {
      row_id,
      item: {
        name,
        unit: thing.unit,
        category_id: thing.categoryId,
        shelf_days: thing.shelfDays,
        pack: thing.pack,
      },
      amount: thing.amount,
      pack: thing.pack,
    }
  }
  const { amount, pack, expiresOn } = bought
  if (!unit) return { item_id, expires_on: expiresOn }
  return amount ? { item_id, amount, pack, expires_on: expiresOn } : null
}

/** Whether it comes into the storage. */
export const isStored = (line: CartLine): boolean =>
  !!line.item_id || !!line.item
