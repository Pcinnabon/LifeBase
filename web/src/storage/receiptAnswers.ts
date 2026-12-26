import type {
  StockUnit,
  StorageReceiptAnswer,
  StorageReceiptRowResponse,
} from '@/api/generated'

/** What the member says about a row of a receipt. */
export interface RowAnswer {
  choice: 'known' | 'new' | 'skip'
  itemId: string | null
  name: string
  unit: StockUnit | null
  /** How much one unit of the receipt is. */
  pack: number
  categoryId: string | null
  shelfDays: number | null
  remember: boolean
}

/** The offer of the section as an answer, to accept or to correct. */
export function offered({ offer }: StorageReceiptRowResponse): RowAnswer {
  return {
    choice: offer?.skip ? 'skip' : offer?.item_id ? 'known' : 'new',
    itemId: offer?.item_id ?? null,
    name: offer?.name ?? '',
    unit: offer?.unit ?? null,
    pack: offer?.pack ?? 1,
    categoryId: offer?.category_id ?? null,
    shelfDays: offer?.shelf_days ?? null,
    remember: true,
  }
}

/** Whether there is enough to save it: a product needs a name. */
export const isReady = ({ choice, itemId, name }: RowAnswer): boolean =>
  choice === 'skip' || (choice === 'known' ? !!itemId : name.trim() !== '')

export function toApi(rowId: string, answer: RowAnswer): StorageReceiptAnswer {
  const { choice, itemId, remember, pack } = answer
  const base = { row_id: rowId, remember }
  if (choice === 'skip') return { ...base, skip: true }
  if (choice === 'known') return { ...base, item_id: itemId, pack }
  return {
    ...base,
    pack,
    item: {
      name: answer.name.trim(),
      unit: answer.unit,
      category_id: answer.categoryId,
      shelf_days: answer.shelfDays,
    },
  }
}
