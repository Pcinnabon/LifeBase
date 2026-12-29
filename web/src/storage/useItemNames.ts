import { keepPreviousData } from '@tanstack/react-query'
import { useListStockItems } from '@/api/generated'
import { useOnline } from '@/pwa/online'

/** The names of what is kept that go with the words. */
export function useItemNames(words: string) {
  const online = useOnline()
  const search = useListStockItems(
    { q: words, limit: 20, offset: 0 },
    {
      query: {
        enabled: online && words !== '',
        placeholderData: keepPreviousData,
      },
    },
  )
  return words ? (search.data?.items ?? []) : []
}
