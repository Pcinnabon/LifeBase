import {
  useGetExpenseSuggestions,
  type ExpenseKind,
  type ExpenseSuggestion,
} from '@/api/generated'
import { sameName } from '@/components/names'

const NONE: ExpenseSuggestion[] = []

/** What the member has written or uploaded before: places and items of this kind. */
export function useSuggestions(kind: ExpenseKind) {
  const { data } = useGetExpenseSuggestions({
    kind: kind === 'income' ? 'income' : 'expense',
  })
  const places = data?.places ?? NONE
  const items = data?.items ?? NONE
  return {
    places,
    items,
    loaded: data !== undefined,
    /** The usual category of what is typed: the item says more than the place. */
    categoryOf: (place: string, item: string) =>
      sameName(items, item)?.category_id ??
      sameName(places, place)?.category_id ??
      null,
  }
}
