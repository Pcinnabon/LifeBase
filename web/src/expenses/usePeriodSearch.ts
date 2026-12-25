import { useDeferredValue, useState } from 'react'
import { useSearchParams } from 'react-router'
import { isPeriod, type Period } from '@/workouts/statsFormat'

/** What a list of shops or products is asked for: a period, which stays in the address,
 * the words of the search, and how many pages of the answer are open. */
export function usePeriodSearch() {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [pages, setPages] = useState(1)
  const asked = params.get('period')
  const period: Period = isPeriod(asked) ? asked : 'month'
  return {
    period,
    search,
    words: useDeferredValue(search.trim()),
    pages,
    choosePeriod: (value: Period) => {
      setPages(1)
      setParams(value === 'month' ? {} : { period: value }, {
        replace: true,
        preventScrollReset: true,
      })
    },
    setSearch: (value: string) => {
      setSearch(value)
      setPages(1)
    },
    showMore: () => setPages(pages + 1),
  }
}
