import type { StockUnit } from '@/api/generated'
import { useAmountInput } from './useAmountInput'

/** What has come, the way it stands on the table: 8 packages of 450 ml. Pieces are only
 * counted. */
export function usePackageInput(
  unit: StockUnit,
  {
    count: startCount,
    size: startSize,
  }: {
    count: number | null
    size: number | null
  },
) {
  const count = useAmountInput('pcs', startCount)
  const size = useAmountInput(unit, startSize)
  const isPieces = unit === 'pcs'
  const one = isPieces ? 1 : size.amount
  return {
    unit,
    count,
    size,
    /** Everything together, in the unit of the item. */
    amount: count.amount !== null && one ? count.amount * one : null,
    /** Null for pieces. */
    pack: isPieces ? null : size.amount || null,
    ok: count.ok && (isPieces || size.ok),
    changed: count.changed || (!isPieces && size.changed),
  }
}

/** An amount that is there already as packages: a part of one is one of its own size. */
export function asPackages(amount: number, pack: number | null) {
  return pack && amount % pack === 0
    ? { count: amount / pack, size: pack }
    : { count: 1, size: amount }
}

/** How much there is to buy or to come, as packages; one, when nobody has said. */
export function startOf(
  given:
    | { unit: StockUnit | null; amount: number | null; pack: number | null }
    | undefined,
) {
  if (!given?.amount) return { count: 1, size: given?.pack ?? null }
  return given.unit === 'pcs'
    ? { count: given.amount, size: null }
    : asPackages(given.amount, given.pack)
}

export type PackageInput = ReturnType<typeof usePackageInput>
