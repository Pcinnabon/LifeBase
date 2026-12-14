import { useQueryClient } from '@tanstack/react-query'

/** Refetches everything cached about programs (lists and single programs). */
export function useRefreshPrograms() {
  const queryClient = useQueryClient()
  return () =>
    queryClient.invalidateQueries({
      predicate: ({ queryKey }) =>
        typeof queryKey[0] === 'string' &&
        queryKey[0].startsWith('/api/v1/programs'),
    })
}
