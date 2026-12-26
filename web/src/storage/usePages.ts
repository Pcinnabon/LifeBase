import {
  useQueries,
  useQuery,
  type UseQueryOptions,
} from '@tanstack/react-query'
import { useState } from 'react'
import type { ApiError } from '@/api/http'

interface Page {
  items: unknown[]
  total: number
}

/** A list that grows by a button. `pageAt` asks for one page; `step` of them come at once,
 * because the API gives no more than a hundred. */
export function usePages<List extends Page>(
  size: number,
  pageAt: (part: {
    limit: number
    offset: number
  }) => UseQueryOptions<List, ApiError>,
  step = 1,
) {
  const [pages, setPages] = useState(step)
  const at = (index: number) => pageAt({ limit: size, offset: index * size })
  // Alone: only then the former list stays on the page while another one is on its way.
  const first = useQuery(at(0))
  const total = first.data?.total ?? 0
  const wanted = Math.min(pages, Math.ceil(total / size))
  const rest = useQueries({
    queries: Array.from({ length: Math.max(0, wanted - 1) }, (_, index) =>
      at(index + 1),
    ),
  })
  const all = [first, ...rest]
  const items: List['items'][number][] = all.flatMap(
    ({ data }) => data?.items ?? [],
  )
  return {
    first,
    items,
    total,
    /** How many are not on the page yet. */
    left: items.length > 0 ? Math.max(0, total - items.length) : 0,
    /** The first page that did not come. */
    failed: all.find(({ isError, data }) => isError && !data),
    showMore: () => setPages(pages + step),
    /** Another list: from its beginning. */
    startOver: () => setPages(step),
  }
}
