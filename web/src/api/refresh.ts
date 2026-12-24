import { useQueryClient } from '@tanstack/react-query'

/** Refetches everything cached whose address starts with one of these; the promise ends
 * once the pages on the screen have the new data. */
export function useRefresh(prefixes: readonly string[]) {
  const queryClient = useQueryClient()
  return () =>
    queryClient.invalidateQueries({
      predicate: ({ queryKey: [address] }) =>
        typeof address === 'string' &&
        prefixes.some((prefix) => address.startsWith(prefix)),
    })
}
