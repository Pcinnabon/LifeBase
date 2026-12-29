import { keepPreviousData } from '@tanstack/react-query'
import { useState } from 'react'
import { useSuggestStockMinimum, type StockUnit } from '@/api/generated'
import { useAmountInput } from './useAmountInput'

/** How much is enough and with how much left to buy more, in packages when their size is
 * known. The minimum starts with a third of enough; the member's own number stays. */
export function useEnoughInput(
  unit: StockUnit,
  pack: number | null,
  start: { enough: number | null; minimum: number | null } = {
    enough: null,
    minimum: null,
  },
) {
  const size = pack ?? 1
  const typedUnit = pack ? 'pcs' : unit
  const inFields = (amount: number | null) => (amount ? amount / size : null)
  const enough = useAmountInput(typedUnit, inFields(start.enough))
  const minimum = useAmountInput(typedUnit, inFields(start.minimum))
  const [isOwn, setOwn] = useState(!!start.minimum)
  const total = enough.amount ? enough.amount * size : null
  const isSuggesting = !isOwn && enough.changed && total !== null
  const hint = useSuggestStockMinimum(
    { enough: total ?? 0, unit, ...(pack ? { pack } : {}) },
    { query: { placeholderData: keepPreviousData, enabled: isSuggesting } },
  )
  const suggested = isSuggesting ? hint.data?.amount || null : null
  const least = isOwn
    ? minimum.amount
      ? minimum.amount * size
      : null
    : suggested
  const isOver = total !== null && least !== null && least >= total
  return {
    enough,
    minimum: {
      ...minimum.field,
      value: isOwn ? minimum.field.value : String(inFields(suggested) ?? ''),
      onChange: (event: Parameters<typeof minimum.field.onChange>[0]) => {
        setOwn(true)
        minimum.field.onChange(event)
      },
    },
    typedUnit,
    isSuggested: suggested !== null,
    isOver,
    /** What to save. */
    total,
    least,
    ok: enough.ok && minimum.ok && !isOver,
    changed: enough.changed || (isOwn && minimum.changed),
  } as const
}
