import {
  getListErrandsQueryOptions,
  useListErrandLabels,
  type ErrandLabelResponse,
  type ListErrandsParams,
} from '@/api/generated'
import { usePages } from '@/storage/usePages'

/** One page holds them all: the limit of labels is half of it. */
const ALL = { limit: 100 }

/** The labels to choose from. */
export function useLabels(): {
  items: ErrandLabelResponse[] | undefined
  error: unknown
} {
  const labels = useListErrandLabels(ALL)
  return { items: labels.data?.items, error: labels.error }
}

/** Errands of a list, a hundred at a time. */
export function useErrands(params: ListErrandsParams, enabled = true) {
  return usePages(ALL.limit, (part) =>
    getListErrandsQueryOptions({ ...params, ...part }, { query: { enabled } }),
  )
}
