import type { StockBarcodeFound, StockUnit } from '@/api/generated'

/** A thing in the list of the scanner: one line for each, however many packages. */
export interface Scanned {
  /** The code it was first seen by. */
  code: string
  /** Null: the household does not know the code yet. */
  item: { id: string; name: string; unit: StockUnit | null } | null
  /** What a receipt calls it. */
  name: string | null
  pack: number
  /** How many packages have been seen of a code nobody knows. */
  times: number
  /** Grams, for what a shop has weighed. */
  weight: number | null
  /** How much has been seen, in the unit of the item. */
  total: number
  /** Of that a receipt has brought already. */
  received: number
  receivedOn: string | null
  expiresOn: string | null
}

export function lineOf(found: StockBarcodeFound, times = 1): Scanned {
  const { item, weight } = found
  const isWeighed = item?.unit === 'g' && weight !== null
  const pack = isWeighed ? weight : found.pack
  return {
    code: found.code,
    item: item && { id: item.id, name: item.name, unit: item.unit },
    name: found.name,
    pack,
    times,
    weight,
    total: pack * times,
    received: found.received ?? 0,
    receivedOn: found.received_on,
    expiresOn: null,
  }
}

/** What will be added: a receipt's part is at home already. */
export const toAdd = ({ total, received }: Scanned): number =>
  Math.max(0, total - received)

/** One more package; the last scanned stands first. */
export function withLine(lines: Scanned[], line: Scanned): Scanned[] {
  const same = lines.find((one) =>
    line.item ? one.item?.id === line.item.id : one.code === line.code,
  )
  if (!same) return [line, ...lines]
  return [
    {
      ...same,
      pack: line.pack,
      times: same.times + line.times,
      total: same.total + line.total,
      received: line.received,
      receivedOn: line.receivedOn,
    },
    ...lines.filter((one) => one !== same),
  ]
}

const KEY = 'lifebase-storage-scanned'

/** The list survives a look at another page or a locked phone, until it is put away. */
export function readScanned(): Scanned[] {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]')
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only this file writes it
    return Array.isArray(kept) ? (kept as Scanned[]) : []
  } catch {
    return []
  }
}

export function keepScanned(lines: Scanned[]): void {
  if (lines.length > 0) sessionStorage.setItem(KEY, JSON.stringify(lines))
  else sessionStorage.removeItem(KEY)
}
